import 'dotenv/config';
import { z } from 'zod';

export function normalizeGeminiModel(rawModel: string): string {
  return rawModel
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim()
    .replace(/^models\//i, '');
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z
    .string()
    .default('gemini-3.8-flash')
    .transform(normalizeGeminiModel)
    .refine((val) => val.length > 0, {
      message: 'GEMINI_MODEL cannot be empty.',
    }),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(30),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  ALLOWED_ORIGINS: parsed.data.FRONTEND_URL.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
};
