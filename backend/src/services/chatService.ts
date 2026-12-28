import { PromptMode } from '../config/libraryRules.js';
import { buildPromptMessages } from '../prompts/systemPrompt.js';
import { validateAndGuardAIResponse } from '../validators/chatValidator.js';
import { AIProvider, AIServiceError, RawAIResponse } from './aiProvider.js';

export class ChatService {
  constructor(private readonly aiProvider: AIProvider) {}

  async processMessage(
    message: string,
    mode: PromptMode
  ): Promise<RawAIResponse> {
    const promptMessages = buildPromptMessages(message, mode);
    const rawOutput = await this.aiProvider.generateStructuredResponse(
      promptMessages,
      mode
    );

    try {
      return validateAndGuardAIResponse(rawOutput);
    } catch {
      throw new AIServiceError(
        'The AI assistant produced an invalid response format. Please try again.',
        502,
        'INVALID_AI_RESPONSE'
      );
    }
  }
}
