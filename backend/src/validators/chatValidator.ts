import { z } from 'zod';
import {
  ALLOWED_LABELS,
  MAX_MESSAGE_LENGTH,
  MAX_REPLY_WORDS,
  PROMPT_MODES,
  PromptMode,
} from '../config/libraryRules.js';
import { RawAIResponse } from '../services/aiProvider.js';
import { countWords, enforceMaxWords } from '../utils/wordCount.js';

export const chatRequestSchema = z.object({
  message: z
    .string({ required_error: 'Message is required.' })
    .transform((val) => val.trim())
    .refine((val) => val.length > 0, {
      message: 'Message cannot be empty.',
    })
    .refine((val) => val.length <= MAX_MESSAGE_LENGTH, {
      message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
    }),
  mode: z.enum(PROMPT_MODES).default('few-shot'),
});

export type ValidatedChatRequest = {
  message: string;
  mode: PromptMode;
};

const aiResponseSchema = z.object({
  label: z.enum(ALLOWED_LABELS),
  reply: z.string().min(1),
  unsupported_details: z.array(z.string()).default([]),
  is_supported: z.boolean(),
});

interface HallucinationRule {
  pattern: RegExp;
  detail: string;
}

const HALLUCINATION_RULES: HallucinationRule[] = [
  {
    pattern: /\$\s*\d+(\.\d+)?|\b\d+(\.\d+)?\s*(dollars?|cents?|usd|inr|rupees?)\b/i,
    detail: 'Invented fine amount',
  },
  {
    pattern: /\b\d+\s*(days?|weeks?|months?|hours?)\b/i,
    detail: 'Invented renewal period or duration',
  },
  {
    pattern: /\b\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)\b/i,
    detail: 'Invented library opening hours',
  },
  {
    pattern: /\b(your book has been renewed|i have renewed your book|renewal is complete)\b/i,
    detail: 'False claim that a book has been renewed',
  },
  {
    pattern: /\b(payment (has been|is) completed|your fine (is|has been) paid)\b/i,
    detail: 'False claim that a fine payment was completed',
  },
];

export function validateChatRequest(body: unknown): ValidatedChatRequest {
  return chatRequestSchema.parse(body);
}

export function validateAndGuardAIResponse(rawContent: string): RawAIResponse {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch {
    throw new Error('Malformed JSON returned by AI provider.');
  }

  const parsed = aiResponseSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error('AI response did not match the required JSON schema.');
  }

  const data = parsed.data;
  let reply = data.reply.trim();
  if (countWords(reply) > MAX_REPLY_WORDS) {
    reply = enforceMaxWords(reply, MAX_REPLY_WORDS);
  }

  const unsupportedDetails = [...data.unsupported_details]
    .map((item) => item.trim())
    .filter(Boolean);

  let isSupported = data.is_supported;

  // Deterministic guardrail to catch fabricated policy claims
  const detectedViolations: string[] = [];
  for (const rule of HALLUCINATION_RULES) {
    if (rule.pattern.test(reply)) {
      detectedViolations.push(rule.detail);
    }
  }

  if (detectedViolations.length > 0) {
    isSupported = false;
    for (const violation of detectedViolations) {
      if (!unsupportedDetails.includes(violation)) {
        unsupportedDetails.push(violation);
      }
    }
    reply =
      'The supplied library rules do not specify those details. Please check the library portal or contact library staff.';
  }

  return {
    label: data.label,
    reply,
    unsupported_details: unsupportedDetails,
    is_supported: isSupported,
  };
}
