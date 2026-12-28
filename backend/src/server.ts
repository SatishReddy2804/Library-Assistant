import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(
    `Library Help Assistant API running on port ${env.PORT} (${env.NODE_ENV})`
  );
  if (
    !env.GEMINI_API_KEY ||
    env.GEMINI_API_KEY === 'your_gemini_api_key_here'
  ) {
    console.warn(
      'Warning: GEMINI_API_KEY is not set. /api/chat will return 503 until configured.'
    );
  }
});
