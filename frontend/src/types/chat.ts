export type ClassificationLabel = 'Renewal' | 'Fine' | 'Other';

export type PromptMode = 'few-shot' | 'zero-shot';

export interface ChatResponseData {
  label: ClassificationLabel;
  reply: string;
  unsupported_details: string[];
  is_supported: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: PromptMode;
  classification?: ClassificationLabel;
  isSupported?: boolean;
  unsupportedDetails?: string[];
  isError?: boolean;
}

export interface HealthResponse {
  success: boolean;
  status: string;
  service: string;
  aiConfigured: boolean;
  timestamp: string;
}
