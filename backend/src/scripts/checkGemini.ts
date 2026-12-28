import { env } from '../config/env.js';
import { buildPromptMessages } from '../prompts/systemPrompt.js';
import { GeminiService } from '../services/geminiService.js';

interface GeminiModelSummary {
  name: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

async function main(): Promise<void> {
  const apiKey = env.GEMINI_API_KEY.trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    console.error('GEMINI_API_KEY is not set in environment or backend/.env.');
    process.exit(1);
  }

  console.log(`Discovering models for configured GEMINI_MODEL="${env.GEMINI_MODEL}"...`);

  const listResponse = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models',
    {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
    }
  );

  if (!listResponse.ok) {
    console.error(`Model discovery failed with HTTP ${listResponse.status}`);
    process.exit(1);
  }

  const payload = (await listResponse.json()) as {
    models?: GeminiModelSummary[];
  };

  const generateContentModels = (payload.models ?? []).filter((m) =>
    m.supportedGenerationMethods?.includes('generateContent')
  );

  console.log(`Found ${generateContentModels.length} generateContent-capable models:`);
  for (const model of generateContentModels) {
    console.log(` - ${model.name.replace(/^models\//, '')} (${model.displayName ?? ''})`);
  }

  console.log(`\nRunning minimal generation test with "${env.GEMINI_MODEL}"...`);
  const service = new GeminiService();
  const promptMessages = buildPromptMessages('Can I renew my book?', 'few-shot');
  const raw = await service.generateStructuredResponse(promptMessages, 'few-shot');
  console.log('Generation succeeded:', raw);
}

main().catch((err) => {
  console.error('Gemini verification failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
