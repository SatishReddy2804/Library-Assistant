import OpenAI from 'openai';
import { env } from '../config/env.js';
import { PromptMode } from '../config/libraryRules.js';
import { ChatPromptMessage } from '../prompts/systemPrompt.js';
import { AIProvider, AIServiceError } from './aiProvider.js';

const RESPONSE_JSON_SCHEMA = {
  name: 'library_assistant_response',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      label: {
        type: 'string',
        enum: ['Renewal', 'Fine', 'Other'],
      },
      reply: {
        type: 'string',
      },
      unsupported_details: {
        type: 'array',
        items: { type: 'string' },
      },
      is_supported: {
        type: 'boolean',
      },
    },
    required: ['label', 'reply', 'unsupported_details', 'is_supported'],
    additionalProperties: false,
  },
} as const;

const MAX_TRANSIENT_RATE_LIMIT_RETRIES = 2;
const BASE_BACKOFF_MS = 500;
const MAX_RETRY_DELAY_MS = 5000;

export interface OpenAIClientLike {
  chat: {
    completions: {
      create: OpenAI['chat']['completions']['create'];
    };
  };
}

function getHeaderValue(
  headers: Record<string, string | null | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target && typeof value === 'string') {
      return value;
    }
  }
  return undefined;
}

type OpenAIAPIError = InstanceType<typeof OpenAI.APIError>;

function isInsufficientQuotaError(error: OpenAIAPIError): boolean {
  const code = error.code?.toLowerCase();
  const type = error.type?.toLowerCase();
  if (code === 'insufficient_quota' || type === 'insufficient_quota') {
    return true;
  }
  const msg = error.message.toLowerCase();
  return (
    msg.includes('insufficient_quota') ||
    msg.includes('exceeded your current quota')
  );
}

function computeRetryDelayMs(
  headers: Record<string, string | null | undefined> | undefined,
  attempt: number
): number {
  const retryAfterMs = getHeaderValue(headers, 'retry-after-ms');
  if (retryAfterMs) {
    const parsedMs = Number(retryAfterMs);
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.min(parsedMs, MAX_RETRY_DELAY_MS);
    }
  }

  const retryAfterSec = getHeaderValue(headers, 'retry-after');
  if (retryAfterSec) {
    const parsedSec = Number(retryAfterSec);
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      return Math.min(parsedSec * 1000, MAX_RETRY_DELAY_MS);
    }
  }

  // Bounded exponential backoff with small jitter
  const exponential = BASE_BACKOFF_MS * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 150);
  return Math.min(exponential + jitter, MAX_RETRY_DELAY_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function logUpstreamError(error: OpenAIAPIError, attempt: number): void {
  const headers = error.headers as
    | Record<string, string | null | undefined>
    | undefined;

  console.error('OpenAI upstream error', {
    provider: 'openai',
    model: env.OPENAI_MODEL,
    attempt,
    status: error.status ?? null,
    code: error.code ?? null,
    type: error.type ?? null,
    requestId:
      error.request_id ?? getHeaderValue(headers, 'x-request-id') ?? null,
    retryAfter: getHeaderValue(headers, 'retry-after') ?? null,
  });
}

export function mapOpenAIError(error: OpenAIAPIError): AIServiceError {
  const code = error.code?.toLowerCase();

  if (error.status === 401 || code === 'invalid_api_key') {
    return new AIServiceError(
      'AI service authentication failed. Please check the server API key configuration.',
      503,
      'AI_AUTH_ERROR'
    );
  }

  if (error.status === 404 || code === 'model_not_found') {
    return new AIServiceError(
      'The configured AI model is unavailable or not accessible for this account.',
      503,
      'AI_MODEL_ACCESS_ERROR'
    );
  }

  if (error.status === 403) {
    return new AIServiceError(
      'AI service access was denied. Please check API permissions.',
      503,
      'AI_AUTH_ERROR'
    );
  }

  if (error.status === 429) {
    if (isInsufficientQuotaError(error)) {
      return new AIServiceError(
        'AI service quota is exhausted. Please check OpenAI billing and usage limits.',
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

  if (
    error.status === 408 ||
    error instanceof OpenAI.APIConnectionTimeoutError ||
    error.name === 'APIConnectionTimeoutError'
  ) {
    return new AIServiceError(
      'The AI service timed out. Please try again.',
      504,
      'AI_TIMEOUT'
    );
  }

  if (
    error.status === 500 ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504 ||
    error instanceof OpenAI.APIConnectionError ||
    error.name === 'APIConnectionError'
  ) {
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

export class OpenAIService implements AIProvider {
  public readonly name = 'openai';
  private client: OpenAIClientLike | null = null;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(
    customClient?: OpenAIClientLike,
    sleepFn: (ms: number) => Promise<void> = sleep
  ) {
    this.client = customClient ?? null;
    this.sleepFn = sleepFn;
  }

  private getClient(): OpenAIClientLike {
    if (this.client) {
      return this.client;
    }

    const apiKey = env.OPENAI_API_KEY.trim();
    if (!apiKey || apiKey === 'your_openai_api_key_here') {
      throw new AIServiceError(
        'AI service is not configured. Please set a valid OPENAI_API_KEY on the server.',
        503,
        'AI_NOT_CONFIGURED'
      );
    }

    this.client = new OpenAI({
      apiKey,
      timeout: env.REQUEST_TIMEOUT_MS,
      maxRetries: 0, // Retries are handled explicitly for transient rate limits only
    });

    return this.client;
  }

  async generateStructuredResponse(
    messages: ChatPromptMessage[],
    _mode: PromptMode
  ): Promise<string> {
    const client = this.getClient();

    for (let attempt = 0; attempt <= MAX_TRANSIENT_RATE_LIMIT_RETRIES; attempt++) {
      try {
        const completion = await client.chat.completions.create({
          model: env.OPENAI_MODEL,
          messages,
          temperature: 0.1,
          max_tokens: 200,
          response_format: {
            type: 'json_schema',
            json_schema: RESPONSE_JSON_SCHEMA,
          },
        });

        const content = completion.choices[0]?.message?.content;
        if (!content) {
          throw new AIServiceError(
            'The AI assistant returned an empty response. Please try again.',
            502,
            'AI_EMPTY_RESPONSE'
          );
        }

        return content;
      } catch (error) {
        if (error instanceof AIServiceError) {
          throw error;
        }

        if (error instanceof OpenAI.APIError) {
          logUpstreamError(error, attempt + 1);

          const isTransientRateLimit =
            error.status === 429 && !isInsufficientQuotaError(error);

          if (
            isTransientRateLimit &&
            attempt < MAX_TRANSIENT_RATE_LIMIT_RETRIES
          ) {
            const headers = error.headers as
              | Record<string, string | null | undefined>
              | undefined;
            const delayMs = computeRetryDelayMs(headers, attempt);
            await this.sleepFn(delayMs);
            continue;
          }

          throw mapOpenAIError(error);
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
      }
    }

    throw new AIServiceError(
      'The AI service is currently busy due to rate limits. Please wait a moment and try again.',
      429,
      'AI_RATE_LIMITED'
    );
  }
}
