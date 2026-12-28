import { ApiError, GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env.js';
import { PromptMode } from '../config/libraryRules.js';
import { ChatPromptMessage } from '../prompts/systemPrompt.js';
import { AIProvider, AIServiceError } from './aiProvider.js';

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    label: {
      type: Type.STRING,
      enum: ['Renewal', 'Fine', 'Other'],
    },
    reply: {
      type: Type.STRING,
    },
    unsupported_details: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    is_supported: {
      type: Type.BOOLEAN,
    },
  },
  required: ['label', 'reply', 'unsupported_details', 'is_supported'],
} as const;

const MAX_TRANSIENT_RATE_LIMIT_RETRIES = 2;
const BASE_BACKOFF_MS = 500;
const MAX_RETRY_DELAY_MS = 5000;

export interface GeminiClientLike {
  models: {
    generateContent: GoogleGenAI['models']['generateContent'];
  };
}

interface ParsedApiErrorDetails {
  reason?: string;
  statusText?: string;
  message?: string;
  requestId?: string;
  retryDelayMs?: number;
}

function sanitizeErrorMessage(message: string): string {
  // Never leak API keys or Bearer tokens in logs
  return message
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .slice(0, 300);
}

function parseGeminiErrorDetails(message: string): ParsedApiErrorDetails {
  const result: ParsedApiErrorDetails = {};

  // @google/genai ApiError.message often contains a JSON payload from Google API
  const jsonStart = message.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(message.slice(jsonStart)) as {
        error?: {
          status?: string;
          message?: string;
          details?: Array<{
            reason?: string;
            retryDelay?: string;
            metadata?: { requestId?: string };
          }>;
        };
      };
      result.statusText = parsed.error?.status;
      result.message = parsed.error?.message;
      const details = parsed.error?.details ?? [];
      for (const detail of details) {
        if (detail.reason && !result.reason) {
          result.reason = detail.reason;
        }
        if (detail.metadata?.requestId && !result.requestId) {
          result.requestId = detail.metadata.requestId;
        }
        if (detail.retryDelay && !result.retryDelayMs) {
          const match = detail.retryDelay.match(/^(\d+(?:\.\d+)?)s$/i);
          if (match) {
            result.retryDelayMs = Math.round(Number(match[1]) * 1000);
          }
        }
      }
    } catch {
      // Ignore non-JSON error messages
    }
  }

  return result;
}

function isQuotaExhaustedError(error: ApiError): boolean {
  const msg = error.message.toLowerCase();
  const details = parseGeminiErrorDetails(error.message);
  if (details.reason === 'QUOTA_EXCEEDED') {
    return true;
  }
  return (
    msg.includes('quota') ||
    msg.includes('billing') ||
    msg.includes('free_tier') ||
    msg.includes('perday') ||
    msg.includes('limit: 0')
  );
}

function isInvalidApiKeyError(error: ApiError): boolean {
  const msg = error.message.toLowerCase();
  const details = parseGeminiErrorDetails(error.message);
  return (
    error.status === 401 ||
    details.reason === 'API_KEY_INVALID' ||
    msg.includes('api key not valid') ||
    msg.includes('api_key_invalid') ||
    msg.includes('invalid api key')
  );
}

function computeRetryDelayMs(error: ApiError, attempt: number): number {
  const details = parseGeminiErrorDetails(error.message);
  if (details.retryDelayMs && details.retryDelayMs > 0) {
    return Math.min(details.retryDelayMs, MAX_RETRY_DELAY_MS);
  }

  const retryInMatch = error.message.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (retryInMatch) {
    const parsedMs = Math.round(Number(retryInMatch[1]) * 1000);
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.min(parsedMs, MAX_RETRY_DELAY_MS);
    }
  }

  const exponential = BASE_BACKOFF_MS * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 150);
  return Math.min(exponential + jitter, MAX_RETRY_DELAY_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function logUpstreamError(error: ApiError, attempt: number): void {
  const details = parseGeminiErrorDetails(error.message);
  console.error('Gemini upstream error', {
    provider: 'gemini',
    model: env.GEMINI_MODEL,
    attempt,
    status: error.status ?? null,
    code: details.statusText ?? null,
    reason: details.reason ?? null,
    requestId: details.requestId ?? null,
    message: sanitizeErrorMessage(details.message ?? error.message),
  });
}

export function mapGeminiError(error: ApiError): AIServiceError {
  if (isInvalidApiKeyError(error)) {
    return new AIServiceError(
      'AI service authentication failed. Please check the server GEMINI_API_KEY configuration.',
      503,
      'AI_AUTH_ERROR'
    );
  }

  if (error.status === 403) {
    return new AIServiceError(
      'AI service access was denied. Please check Gemini API permissions.',
      503,
      'AI_PERMISSION_DENIED'
    );
  }

  if (error.status === 404) {
    return new AIServiceError(
      'The configured Gemini model is unavailable or not accessible for this project.',
      503,
      'AI_MODEL_ACCESS_ERROR'
    );
  }

  if (error.status === 429) {
    if (isQuotaExhaustedError(error)) {
      return new AIServiceError(
        'Gemini API quota is exhausted. Please check your Google AI Studio usage limits or billing.',
        503,
        'AI_INSUFFICIENT_QUOTA'
      );
    }

    return new AIServiceError(
      'The AI service is currently busy due to rate limits. Please wait a moment and try again.',
      429,
      'AI_RATE_LIMITED'
    );
  }

  if (error.status === 408 || error.status === 504) {
    return new AIServiceError(
      'The AI service timed out. Please try again.',
      504,
      'AI_TIMEOUT'
    );
  }

  if (error.status === 500 || error.status === 502 || error.status === 503) {
    return new AIServiceError(
      'The AI provider is temporarily unavailable. Please try again shortly.',
      502,
      'AI_PROVIDER_UNAVAILABLE'
    );
  }

  if (error.status === 400 || error.status === 422) {
    return new AIServiceError(
      'The AI request could not be processed. Please try again.',
      502,
      'AI_BAD_REQUEST'
    );
  }

  return new AIServiceError(
    'Unable to reach the AI service right now. Please try again shortly.',
    502,
    'AI_PROVIDER_ERROR'
  );
}

function isTimeoutOrAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const name = error.name.toLowerCase();
  const msg = error.message.toLowerCase();
  return (
    name === 'aborterror' ||
    name === 'timeouterror' ||
    msg.includes('timed out') ||
    msg.includes('timeout')
  );
}

function isNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('econnreset') ||
    msg.includes('network')
  );
}

export class GeminiService implements AIProvider {
  public readonly name = 'gemini';
  private client: GeminiClientLike | null = null;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(
    customClient?: GeminiClientLike,
    sleepFn: (ms: number) => Promise<void> = sleep
  ) {
    this.client = customClient ?? null;
    this.sleepFn = sleepFn;
  }

  private getClient(): GeminiClientLike {
    if (this.client) {
      return this.client;
    }

    const apiKey = env.GEMINI_API_KEY.trim();
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      throw new AIServiceError(
        'AI service is not configured. Please set a valid GEMINI_API_KEY on the server.',
        503,
        'AI_NOT_CONFIGURED'
      );
    }

    this.client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: env.REQUEST_TIMEOUT_MS,
      },
    });

    return this.client;
  }

  async generateStructuredResponse(
    messages: ChatPromptMessage[],
    _mode: PromptMode
  ): Promise<string> {
    const client = this.getClient();

    const systemMessage = messages.find((m) => m.role === 'system')?.content;
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.content }],
      }));

    for (let attempt = 0; attempt <= MAX_TRANSIENT_RATE_LIMIT_RETRIES; attempt++) {
      const timeoutController = new AbortController();
      const timeoutId = setTimeout(
        () => timeoutController.abort(),
        env.REQUEST_TIMEOUT_MS
      );

      try {
        const response = await client.models.generateContent({
          model: env.GEMINI_MODEL,
          contents,
          config: {
            systemInstruction: systemMessage,
            temperature: 0.1,
            maxOutputTokens: 256,
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            abortSignal: timeoutController.signal,
          },
        });

        const text = response.text?.trim();
        if (!text) {
          throw new AIServiceError(
            'The AI assistant returned an empty response. Please try again.',
            502,
            'AI_EMPTY_RESPONSE'
          );
        }

        return text;
      } catch (error) {
        if (error instanceof AIServiceError) {
          throw error;
        }

        if (error instanceof ApiError) {
          logUpstreamError(error, attempt + 1);

          const isTransientRateLimit =
            error.status === 429 && !isQuotaExhaustedError(error);

          if (
            isTransientRateLimit &&
            attempt < MAX_TRANSIENT_RATE_LIMIT_RETRIES
          ) {
            const delayMs = computeRetryDelayMs(error, attempt);
            await this.sleepFn(delayMs);
            continue;
          }

          throw mapGeminiError(error);
        }

        if (isTimeoutOrAbortError(error)) {
          console.error('Gemini request timed out', {
            provider: this.name,
            model: env.GEMINI_MODEL,
            attempt: attempt + 1,
          });
          throw new AIServiceError(
            'The AI service timed out. Please try again.',
            504,
            'AI_TIMEOUT'
          );
        }

        if (isNetworkError(error)) {
          console.error('Gemini network error', {
            provider: this.name,
            model: env.GEMINI_MODEL,
            attempt: attempt + 1,
            errorName: error instanceof Error ? error.name : 'NetworkError',
          });
          throw new AIServiceError(
            'Unable to reach the AI provider due to a network error. Please try again shortly.',
            502,
            'AI_PROVIDER_UNAVAILABLE'
          );
        }

        console.error('Unexpected non-provider AI error', {
          provider: this.name,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        });

        throw new AIServiceError(
          'An unexpected error occurred while processing your request.',
          500,
          'INTERNAL_AI_ERROR'
        );
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw new AIServiceError(
      'The AI service is currently busy due to rate limits. Please wait a moment and try again.',
      429,
      'AI_RATE_LIMITED'
    );
  }
}
