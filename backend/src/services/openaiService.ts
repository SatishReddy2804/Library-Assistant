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

export class OpenAIService implements AIProvider {
  public readonly name = 'openai';
  private client: OpenAI | null = null;

  private getClient(): OpenAI {
    const apiKey = env.OPENAI_API_KEY.trim();
    if (!apiKey || apiKey === 'your_openai_api_key_here') {
      throw new AIServiceError(
        'AI service is not configured. Please set a valid OPENAI_API_KEY on the server.',
        503,
        'AI_NOT_CONFIGURED'
      );
    }

    if (!this.client) {
      this.client = new OpenAI({
        apiKey,
        timeout: env.REQUEST_TIMEOUT_MS,
        maxRetries: 1,
      });
    }

    return this.client;
  }

  async generateStructuredResponse(
    messages: ChatPromptMessage[],
    _mode: PromptMode
  ): Promise<string> {
    const client = this.getClient();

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
        if (error.status === 401 || error.status === 403) {
          throw new AIServiceError(
            'AI service authentication failed. Please contact the administrator.',
            503,
            'AI_AUTH_ERROR'
          );
        }
        if (error.status === 429) {
          throw new AIServiceError(
            'The AI service is currently busy. Please wait a moment and try again.',
            429,
            'AI_RATE_LIMITED'
          );
        }
        if (error.status === 408 || error.name === 'APIConnectionTimeoutError') {
          throw new AIServiceError(
            'The AI service timed out. Please try again.',
            504,
            'AI_TIMEOUT'
          );
        }
        throw new AIServiceError(
          'Unable to reach the AI service right now. Please try again shortly.',
          502,
          'AI_PROVIDER_ERROR'
        );
      }

      throw new AIServiceError(
        'An unexpected error occurred while processing your request.',
        500,
        'INTERNAL_AI_ERROR'
      );
    }
  }
}
