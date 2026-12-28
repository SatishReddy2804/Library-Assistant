import { BookOpen, Trash2 } from 'lucide-react';

export type AssistantStatus = 'checking' | 'online' | 'degraded' | 'offline';

interface HeaderProps {
  status: AssistantStatus;
  hasMessages: boolean;
  onClearChat: () => void;
}

const STATUS_STYLES: Record<
  AssistantStatus,
  { dot: string; label: string; badge: string }
> = {
  checking: {
    dot: 'bg-amber-400 animate-pulse',
    label: 'Connecting...',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  online: {
    dot: 'bg-emerald-500',
    label: 'AI Assistant Online',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  degraded: {
    dot: 'bg-amber-500',
    label: 'API Key Needed',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  offline: {
    dot: 'bg-rose-500',
    label: 'Backend Offline',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function Header({ status, hasMessages, onClearChat }: HeaderProps) {
  const statusInfo = STATUS_STYLES[status];

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Library Help Assistant
            </h1>
            <p className="truncate text-xs text-slate-500 sm:text-sm">
              Your Intelligent College Library Support
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusInfo.badge}`}
            title="Live backend & AI service status"
          >
            <span className={`h-2 w-2 rounded-full ${statusInfo.dot}`} />
            <span className="hidden xs:inline sm:inline">{statusInfo.label}</span>
          </div>

          {hasMessages && (
            <button
              type="button"
              onClick={onClearChat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              title="Clear conversation"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Clear chat</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
