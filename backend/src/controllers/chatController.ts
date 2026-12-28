import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ChatService } from '../services/chatService.js';
import { validateChatRequest } from '../validators/chatValidator.js';

export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  getHealth = (_req: Request, res: Response): void => {
    const isAiConfigured =
      Boolean(env.GEMINI_API_KEY.trim()) &&
      env.GEMINI_API_KEY.trim() !== 'your_gemini_api_key_here';

    res.status(200).json({
      success: true,
      status: 'healthy',
      service: 'library-help-assistant-api',
      aiConfigured: isAiConfigured,
      timestamp: new Date().toISOString(),
    });
  };

  postChat = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { message, mode } = validateChatRequest(req.body);
      const data = await this.chatService.processMessage(message, mode);

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  };
}
