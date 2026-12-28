import { ClassificationLabel, PromptMode } from '../config/libraryRules.js';
import { ChatPromptMessage } from '../prompts/systemPrompt.js';

export interface RawAIResponse {
  label: ClassificationLabel;
  reply: string;
  unsupported_details: string[];
  is_supported: boolean;
}

export interface AIProvider {
  readonly name: string;
  generateStructuredResponse(
    messages: ChatPromptMessage[],
    mode: PromptMode
  ): Promise<string>;
}

export class AIServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = 'AI_SERVICE_ERROR') {
    super(message);
    this.name = 'AIServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}
