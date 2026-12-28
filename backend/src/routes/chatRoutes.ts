import { Router } from 'express';
import { ChatController } from '../controllers/chatController.js';
import { chatRateLimiter } from '../middleware/rateLimiter.js';

export function createChatRouter(controller: ChatController): Router {
  const router = Router();

  router.get('/health', controller.getHealth);
  router.post('/chat', chatRateLimiter, controller.postChat);

  return router;
}
