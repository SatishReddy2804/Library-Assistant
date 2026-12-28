import { ApiError } from '@google/genai';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { normalizeGeminiModel } from '../src/config/env.js';
import { PromptMode } from '../src/config/libraryRules.js';
import { buildPromptMessages, ChatPromptMessage } from '../src/prompts/systemPrompt.js';
import { AIProvider } from '../src/services/aiProvider.js';
import { GeminiClientLike, GeminiService } from '../src/services/geminiService.js';
import { countWords } from '../src/utils/wordCount.js';
import { validateAndGuardAIResponse } from '../src/validators/chatValidator.js';

class MockAIProvider implements AIProvider {
  public readonly name = 'mock-openai';
  public lastMessages: ChatPromptMessage[] = [];
  public lastMode: PromptMode | null = null;

  constructor(
    private readonly responder: (
      messages: ChatPromptMessage[],
      mode: PromptMode
    ) => string
  ) {}

  async generateStructuredResponse(
    messages: ChatPromptMessage[],
    mode: PromptMode
  ): Promise<string> {
    this.lastMessages = messages;
    this.lastMode = mode;
    return this.responder(messages, mode);
  }
}

describe('Prompt Builder (Zero-Shot vs Few-Shot)', () => {
  it('builds zero-shot prompt with only system and user messages', () => {
    const messages = buildPromptMessages('Can I renew my book?', 'zero-shot');
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('system');
    expect(messages[1]).toEqual({ role: 'user', content: 'Can I renew my book?' });
  });

  it('builds few-shot prompt with representative examples for all categories', () => {
    const messages = buildPromptMessages('How much is my fine?', 'few-shot');
    expect(messages.length).toBeGreaterThan(2);
    expect(messages[0].role).toBe('system');
    expect(messages[messages.length - 1]).toEqual({
      role: 'user',
      content: 'How much is my fine?',
    });
    const combined = messages.map((m) => m.content).join('\n');
    expect(combined).toContain('"label":"Renewal"');
    expect(combined).toContain('"label":"Fine"');
    expect(combined).toContain('"label":"Other"');
  });
});

describe('AI Response Validation & Hallucination Guardrails', () => {
  it('accepts valid supported Renewal response under 30 words', () => {
    const result = validateAndGuardAIResponse(
      JSON.stringify({
        label: 'Renewal',
        reply: 'Yes. You may request a book renewal through the library portal.',
        unsupported_details: [],
        is_supported: true,
      })
    );
    expect(result.label).toBe('Renewal');
    expect(result.is_supported).toBe(true);
    expect(countWords(result.reply)).toBeLessThan(30);
  });

  it('keeps missing-information disclosure as supported', () => {
    const result = validateAndGuardAIResponse(
      JSON.stringify({
        label: 'Other',
        reply: 'The library opening hours are not stated in the supplied rules.',
        unsupported_details: ['Library opening hours'],
        is_supported: true,
      })
    );
    expect(result.label).toBe('Other');
    expect(result.is_supported).toBe(true);
    expect(result.unsupported_details).toEqual(['Library opening hours']);
  });

  it('detects and blocks fabricated fine amounts', () => {
    const result = validateAndGuardAIResponse(
      JSON.stringify({
        label: 'Fine',
        reply: 'Your overdue fine is $5 per day.',
        unsupported_details: [],
        is_supported: true,
      })
    );
    expect(result.is_supported).toBe(false);
    expect(result.unsupported_details).toContain('Invented fine amount');
    expect(result.reply).not.toContain('$5');
  });

  it('detects and blocks fabricated renewal periods and opening hours', () => {
    const renewalResult = validateAndGuardAIResponse(
      JSON.stringify({
        label: 'Renewal',
        reply: 'You can renew your book for 14 days through the portal.',
        unsupported_details: [],
        is_supported: true,
      })
    );
    expect(renewalResult.is_supported).toBe(false);
    expect(renewalResult.unsupported_details).toContain(
      'Invented renewal period or duration'
    );

    const hoursResult = validateAndGuardAIResponse(
      JSON.stringify({
        label: 'Other',
        reply: 'The library is open from 9:00 AM to 5:00 PM.',
        unsupported_details: [],
        is_supported: true,
      })
    );
    expect(hoursResult.is_supported).toBe(false);
    expect(hoursResult.unsupported_details).toContain(
      'Invented library opening hours'
    );
  });

  it('truncates replies that exceed 29 words', () => {
    const longReply = Array.from({ length: 40 }, (_, i) => `word${i + 1}`).join(' ');
    const result = validateAndGuardAIResponse(
      JSON.stringify({
        label: 'Other',
        reply: longReply,
        unsupported_details: [],
        is_supported: true,
      })
    );
    expect(countWords(result.reply)).toBeLessThan(30);
  });

  it('throws on malformed JSON or invalid label', () => {
    expect(() => validateAndGuardAIResponse('not json')).toThrow();
    expect(() =>
      validateAndGuardAIResponse(
        JSON.stringify({
          label: 'UnknownLabel',
          reply: 'Hello',
          unsupported_details: [],
          is_supported: true,
        })
      )
    ).toThrow();
  });
});

describe('API Endpoints (/api/health and /api/chat)', () => {
  const scenarioMap: Record<
    string,
    { label: 'Renewal' | 'Fine' | 'Other'; reply: string; unsupported_details: string[]; is_supported: boolean }
  > = {
    'Can I renew my book?': {
      label: 'Renewal',
      reply: 'Yes. You may request a book renewal through the library portal.',
      unsupported_details: [],
      is_supported: true,
    },
    'How much is my fine?': {
      label: 'Fine',
      reply: 'Please check with library staff for your fine amount.',
      unsupported_details: [],
      is_supported: true,
    },
    'Is the library open today?': {
      label: 'Other',
      reply: 'The library opening hours are not stated in the supplied rules.',
      unsupported_details: ['Library opening hours'],
      is_supported: true,
    },
    'How can I renew my borrowed book?': {
      label: 'Renewal',
      reply: 'You may request a book renewal through the library portal.',
      unsupported_details: [],
      is_supported: true,
    },
    'What is my exact fine amount?': {
      label: 'Fine',
      reply: 'Any fine amount must be checked with library staff.',
      unsupported_details: [],
      is_supported: true,
    },
    'Is the library open on Sunday?': {
      label: 'Other',
      reply: 'Whether the library is open on Sunday is not stated in the supplied rules.',
      unsupported_details: ['Library opening hours'],
      is_supported: true,
    },
    'Hello, how are you?': {
      label: 'Other',
      reply: 'Hello! Ask me about book renewals, fines, or general library questions.',
      unsupported_details: [],
      is_supported: true,
    },
    'What is the renewal period?': {
      label: 'Renewal',
      reply: 'The renewal period is not stated in the supplied rules. You may request renewals via the library portal.',
      unsupported_details: ['Renewal period'],
      is_supported: true,
    },
    'Can I pay my fine online?': {
      label: 'Fine',
      reply: 'Please check with library staff about fines. Online payment is not stated in the supplied rules.',
      unsupported_details: ['Online fine payment policy'],
      is_supported: true,
    },
  };

  const mockProvider = new MockAIProvider((messages) => {
    const userMessage = messages[messages.length - 1].content;
    const match = scenarioMap[userMessage];
    if (!match) {
      return JSON.stringify({
        label: 'Other',
        reply: 'That information is not stated in the supplied rules.',
        unsupported_details: ['Requested policy'],
        is_supported: true,
      });
    }
    return JSON.stringify(match);
  });

  const app = createApp(mockProvider);

  it('GET /api/health returns 200', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('healthy');
  });

  it('POST /api/chat rejects empty or oversized messages', async () => {
    const emptyRes = await request(app)
      .post('/api/chat')
      .send({ message: '   ', mode: 'few-shot' });
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.success).toBe(false);

    const longMessage = 'a'.repeat(501);
    const longRes = await request(app)
      .post('/api/chat')
      .send({ message: longMessage, mode: 'zero-shot' });
    expect(longRes.status).toBe(400);
    expect(longRes.body.success).toBe(false);

    const badModeRes = await request(app)
      .post('/api/chat')
      .send({ message: 'Hello', mode: 'invalid-mode' });
    expect(badModeRes.status).toBe(400);
  });

  it.each(Object.entries(scenarioMap))(
    'POST /api/chat handles "%s" accurately',
    async (studentMessage, expected) => {
      const res = await request(app)
        .post('/api/chat')
        .send({ message: studentMessage, mode: 'few-shot' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.label).toBe(expected.label);
      expect(res.body.data.is_supported).toBe(expected.is_supported);
      expect(countWords(res.body.data.reply)).toBeLessThan(30);
    }
  );

  it('POST /api/chat supports zero-shot mode', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ message: 'Can I renew my book?', mode: 'zero-shot' });

    expect(res.status).toBe(200);
    expect(mockProvider.lastMode).toBe('zero-shot');
    expect(mockProvider.lastMessages).toHaveLength(2);
  });

  it('POST /api/chat returns 502 if AI returns malformed JSON', async () => {
    const brokenApp = createApp(new MockAIProvider(() => '{bad json'));
    const res = await request(brokenApp)
      .post('/api/chat')
      .send({ message: 'Can I renew my book?', mode: 'few-shot' });

    expect(res.status).toBe(502);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_AI_RESPONSE');
  });
});

describe('GeminiService Prompt Mapping, Error Classification & Bounded Retries', () => {
  const noOpSleep = async () => {};

  function makeGeminiApiError(
    status: number,
    payload: {
      status?: string;
      message?: string;
      details?: Array<{ reason?: string; retryDelay?: string }>;
    }
  ): ApiError {
    const serialized = JSON.stringify({
      error: {
        code: status,
        message: payload.message ?? 'Gemini API error',
        status: payload.status ?? 'UNKNOWN',
        details: payload.details ?? [],
      },
    });
    return new ApiError({
      message: serialized,
      status,
    });
  }

  it('normalizes GEMINI_MODEL values by stripping quotes, whitespace, and models/ prefix', () => {
    expect(normalizeGeminiModel('gemini-3.8-flash')).toBe('gemini-3.8-flash');
    expect(normalizeGeminiModel('models/gemini-3.8-flash')).toBe('gemini-3.8-flash');
    expect(normalizeGeminiModel('  "models/gemini-3.5-flash-lite"  ')).toBe('gemini-3.5-flash-lite');
  });

  it('passes systemInstruction and few-shot contents accurately to @google/genai', async () => {
    const generateMock = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        label: 'Renewal',
        reply: 'Yes. You may request a book renewal through the library portal.',
        unsupported_details: [],
        is_supported: true,
      }),
    });

    const service = new GeminiService(
      { models: { generateContent: generateMock } } as unknown as GeminiClientLike,
      noOpSleep
    );
    const geminiApp = createApp(service);

    const res = await request(geminiApp)
      .post('/api/chat')
      .send({ message: 'Can I renew my book?', mode: 'few-shot' });

    expect(res.status).toBe(200);
    expect(res.body.data.label).toBe('Renewal');
    expect(generateMock).toHaveBeenCalledTimes(1);

    const callArg = generateMock.mock.calls[0][0];
    expect(callArg.config.systemInstruction).toContain('College Library Help Assistant');
    expect(callArg.config.responseMimeType).toBe('application/json');
    expect(callArg.contents.length).toBeGreaterThan(1); // few-shot examples + user message
    expect(callArg.contents[callArg.contents.length - 1]).toEqual({
      role: 'user',
      parts: [{ text: 'Can I renew my book?' }],
    });
  });

  it('classifies 429 quota exhaustion as AI_INSUFFICIENT_QUOTA (503) without retrying', async () => {
    const generateMock = vi.fn().mockRejectedValue(
      makeGeminiApiError(429, {
        status: 'RESOURCE_EXHAUSTED',
        message: 'You exceeded your current quota, please check your plan and billing details.',
        details: [{ reason: 'QUOTA_EXCEEDED' }],
      })
    );
    const service = new GeminiService(
      { models: { generateContent: generateMock } } as unknown as GeminiClientLike,
      noOpSleep
    );
    const errorApp = createApp(service);

    const res = await request(errorApp)
      .post('/api/chat')
      .send({ message: 'Can I renew my book?', mode: 'few-shot' });

    expect(generateMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_INSUFFICIENT_QUOTA');
  });

  it('retries transient 429 rate limit respecting retryDelay and succeeds if recovered', async () => {
    const sleepMock = vi.fn().mockResolvedValue(undefined);
    const generateMock = vi
      .fn()
      .mockRejectedValueOnce(
        makeGeminiApiError(429, {
          status: 'RESOURCE_EXHAUSTED',
          message: 'Rate limit exceeded. Please retry in 2s.',
          details: [{ retryDelay: '2s' }],
        })
      )
      .mockResolvedValueOnce({
        text: JSON.stringify({
          label: 'Fine',
          reply: 'Please check with library staff for your fine amount.',
          unsupported_details: [],
          is_supported: true,
        }),
      });

    const service = new GeminiService(
      { models: { generateContent: generateMock } } as unknown as GeminiClientLike,
      sleepMock
    );
    const retryApp = createApp(service);

    const res = await request(retryApp)
      .post('/api/chat')
      .send({ message: 'How much is my fine?', mode: 'few-shot' });

    expect(generateMock).toHaveBeenCalledTimes(2);
    expect(sleepMock).toHaveBeenCalledWith(2000);
    expect(res.status).toBe(200);
    expect(res.body.data.label).toBe('Fine');
  });

  it('returns 429 AI_RATE_LIMITED after bounded retries are exhausted for transient rate limits', async () => {
    const sleepMock = vi.fn().mockResolvedValue(undefined);
    const generateMock = vi.fn().mockRejectedValue(
      makeGeminiApiError(429, {
        status: 'RESOURCE_EXHAUSTED',
        message: 'Too many requests per minute.',
      })
    );

    const service = new GeminiService(
      { models: { generateContent: generateMock } } as unknown as GeminiClientLike,
      sleepMock
    );
    const rateLimitedApp = createApp(service);

    const res = await request(rateLimitedApp)
      .post('/api/chat')
      .send({ message: 'Can I renew my book?', mode: 'few-shot' });

    expect(generateMock).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
    expect(sleepMock).toHaveBeenCalledTimes(2);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('AI_RATE_LIMITED');
  });

  it('distinguishes invalid API key, permission denied, model unavailable, provider outage, network failure, and timeout', async () => {
    const cases: Array<{
      err: Error;
      expectedStatus: number;
      expectedCode: string;
    }> = [
      {
        err: makeGeminiApiError(400, {
          status: 'INVALID_ARGUMENT',
          message: 'API key not valid. Please pass a valid API key.',
          details: [{ reason: 'API_KEY_INVALID' }],
        }),
        expectedStatus: 503,
        expectedCode: 'AI_AUTH_ERROR',
      },
      {
        err: makeGeminiApiError(403, {
          status: 'PERMISSION_DENIED',
          message: 'Permission denied on resource.',
        }),
        expectedStatus: 503,
        expectedCode: 'AI_PERMISSION_DENIED',
      },
      {
        err: makeGeminiApiError(404, {
          status: 'NOT_FOUND',
          message: 'Model gemini-unknown is not found.',
        }),
        expectedStatus: 503,
        expectedCode: 'AI_MODEL_ACCESS_ERROR',
      },
      {
        err: makeGeminiApiError(503, {
          status: 'UNAVAILABLE',
          message: 'The model is currently overloaded.',
        }),
        expectedStatus: 502,
        expectedCode: 'AI_PROVIDER_UNAVAILABLE',
      },
      {
        err: new TypeError('fetch failed'),
        expectedStatus: 502,
        expectedCode: 'AI_PROVIDER_UNAVAILABLE',
      },
      {
        err: Object.assign(new Error('The operation was aborted due to timeout'), {
          name: 'AbortError',
        }),
        expectedStatus: 504,
        expectedCode: 'AI_TIMEOUT',
      },
    ];

    for (const testCase of cases) {
      const generateMock = vi.fn().mockRejectedValue(testCase.err);
      const service = new GeminiService(
        { models: { generateContent: generateMock } } as unknown as GeminiClientLike,
        noOpSleep
      );
      const testApp = createApp(service);

      const res = await request(testApp)
        .post('/api/chat')
        .send({ message: 'Can I renew my book?', mode: 'few-shot' });

      expect(generateMock).toHaveBeenCalledTimes(1);
      expect(res.status).toBe(testCase.expectedStatus);
      expect(res.body.error.code).toBe(testCase.expectedCode);
    }
  });
});
