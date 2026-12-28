import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { ChatController } from './controllers/chatController.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createChatRouter } from './routes/chatRoutes.js';
import { AIProvider } from './services/aiProvider.js';
import { ChatService } from './services/chatService.js';
import { OpenAIService } from './services/openaiService.js';

const NETLIFY_ORIGIN_REGEX = /^https:\/\/[a-z0-9-]+(?:--[a-z0-9-]+)*\.netlify\.app$/i;

export function createApp(customProvider?: AIProvider): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow non-browser clients (curl, health checks, server-to-server)
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (
          env.ALLOWED_ORIGINS.includes('*') ||
          env.ALLOWED_ORIGINS.includes(normalizedOrigin) ||
          NETLIFY_ORIGIN_REGEX.test(normalizedOrigin)
        ) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '16kb' }));

  const aiProvider = customProvider ?? new OpenAIService();
  const chatService = new ChatService(aiProvider);
  const chatController = new ChatController(chatService);

  app.use('/api', createChatRouter(chatController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
