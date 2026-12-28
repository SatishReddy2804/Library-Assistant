import { ChatResponseData, HealthResponse, PromptMode } from '../types/chat';

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '').replace(/\/api$/i, '');
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:5000';
  }
  throw new Error(
    'Backend API URL is not configured. Set VITE_API_BASE_URL in your deployment environment.'
  );
}

interface ApiErrorBody {
  success?: false;
  error?: {
    code?: string;
    message?: string;
  };
}

interface ApiSuccessBody<T> {
  success: true;
  data: T;
}

const HEALTH_CHECK_TIMEOUT_MS = 15000;

export async function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const baseUrl = getApiBaseUrl();
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), HEALTH_CHECK_TIMEOUT_MS);

  const onCallerAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', onCallerAbort, { once: true });

  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      signal: timeoutController.signal,
    });

    if (!response.ok) {
      throw new Error(`Backend health check failed with status ${response.status}.`);
    }

    const data = (await response.json()) as HealthResponse;
    if (!data || data.success !== true || data.status !== 'healthy') {
      throw new Error('Backend reported an unhealthy status.');
    }

    return data;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

export async function sendChatMessage(
  message: string,
  mode: PromptMode,
  signal?: AbortSignal
): Promise<ChatResponseData> {
  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message, mode }),
    signal,
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccessBody<ChatResponseData>
    | ApiErrorBody
    | null;

  if (!response.ok) {
    const errorMessage =
      payload && 'error' in payload && payload.error?.message
        ? payload.error.message
        : `Request failed with status ${response.status}.`;
    throw new Error(errorMessage);
  }

  if (!payload || !('data' in payload)) {
    throw new Error('Unexpected response format from the server.');
  }

  return payload.data;
}
