import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { BookMarked, Loader2, Send, ShieldCheck } from 'lucide-react';
import { ExamplePrompts } from './components/ExamplePrompts';
import { AssistantStatus, Header } from './components/Header';
import { MessageBubble } from './components/MessageBubble';
import { PromptModeSelector } from './components/PromptModeSelector';
import { checkHealth, sendChatMessage } from './services/api';
import { ChatMessage, PromptMode } from './types/chat';

const MAX_MESSAGE_LENGTH = 500;

function formatTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<PromptMode>('few-shot');
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<AssistantStatus>('checking');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal)
      .then((res) => {
        if (res.aiConfigured) {
          setStatus('online');
        } else {
          setStatus('degraded');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus('offline');
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const submitMessage = async (textToSubmit: string) => {
    const trimmed = textToSubmit.trim();
    if (!trimmed || isLoading || isSubmittingRef.current) return;

    isSubmittingRef.current = true;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: formatTime(),
      mode,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const data = await sendChatMessage(trimmed, mode);
      const aiMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        timestamp: formatTime(),
        mode,
        classification: data.label,
        isSupported: data.is_supported,
        unsupportedDetails: data.unsupported_details,
      };
      setMessages((prev) => [...prev, aiMessage]);
      if (status === 'offline') {
        setStatus('online');
      }
    } catch (error) {
      const errorText =
        error instanceof Error
          ? error.message
          : 'Unable to reach the Library Help Assistant. Please try again.';

      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: errorText,
        timestamp: formatTime(),
        mode,
        isError: true,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      isSubmittingRef.current = false;
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage(input);
    }
  };

  const handleExampleSelect = (question: string) => {
    void submitMessage(question);
  };

  const handleClearChat = () => {
    setMessages([]);
    inputRef.current?.focus();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
      <Header
        status={status}
        hasMessages={messages.length > 0}
        onClearChat={handleClearChat}
      />

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-3 py-4 sm:px-6 sm:py-6">
        {/* Controls Bar */}
        <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>
              Answers strictly follow official college library rules (no
              hallucinated policies).
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <span className="text-xs font-medium text-slate-500">
              Prompt Mode:
            </span>
            <PromptModeSelector
              mode={mode}
              onChange={setMode}
              disabled={isLoading}
            />
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
            {messages.length === 0 ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center px-2 py-6">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <BookMarked className="h-7 w-7" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
                  Welcome to the College Library Help Assistant
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-600 leading-relaxed">
                  Ask me about <strong className="font-medium text-slate-800">book renewals</strong>,{' '}
                  <strong className="font-medium text-slate-800">library fines</strong>, or{' '}
                  <strong className="font-medium text-slate-800">general library questions</strong>.
                  I classify every request and respond concisely using only verified library rules.
                </p>

                <div className="mt-6 grid w-full max-w-lg grid-cols-1 gap-2.5 text-left sm:grid-cols-3">
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
                    <span className="text-xs font-semibold text-indigo-700">
                      Renewal
                    </span>
                    <p className="mt-1 text-xs text-slate-600">
                      Portal instructions for extending borrowed books.
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
                    <span className="text-xs font-semibold text-amber-700">
                      Fine
                    </span>
                    <p className="mt-1 text-xs text-slate-600">
                      Guidance on checking penalty amounts with staff.
                    </p>
                  </div>
                  <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3">
                    <span className="text-xs font-semibold text-teal-700">
                      Other
                    </span>
                    <p className="mt-1 text-xs text-slate-600">
                      Transparent disclosure when hours or policies are unlisted.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <MessageBubble key={msg.id} message={msg} />
                ))}
              </>
            )}

            {isLoading && (
              <div className="animate-message-in flex items-center gap-2.5 text-sm text-slate-500">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600">
                  Classifying intent & verifying against library rules...
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Example Prompts + Input Dock */}
          <div className="border-t border-slate-200 bg-slate-50/70 p-3 sm:p-4 space-y-3">
            <ExamplePrompts
              onSelect={handleExampleSelect}
              disabled={isLoading}
            />

            <form onSubmit={handleSubmit} className="flex items-end gap-2">
              <div className="relative flex-1">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) =>
                    setInput(e.target.value.slice(0, MAX_MESSAGE_LENGTH))
                  }
                  onKeyDown={handleKeyDown}
                  placeholder="Ask a library question (e.g., Can I renew my book?)..."
                  disabled={isLoading}
                  aria-label="Student message"
                  className="max-h-32 min-h-[44px] w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-14 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
                />
                <span className="pointer-events-none absolute bottom-2.5 right-3 text-[11px] text-slate-400">
                  {input.length}/{MAX_MESSAGE_LENGTH}
                </span>
              </div>

              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
