import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  HelpCircle,
  Info,
  Receipt,
  RefreshCw,
  User,
} from 'lucide-react';
import { ChatMessage, ClassificationLabel } from '../types/chat';

interface MessageBubbleProps {
  message: ChatMessage;
}

const LABEL_CONFIG: Record<
  ClassificationLabel,
  {
    bg: string;
    text: string;
    border: string;
    icon: typeof RefreshCw;
  }
> = {
  Renewal: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    icon: RefreshCw,
  },
  Fine: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    icon: Receipt,
  },
  Other: {
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    border: 'border-teal-200',
    icon: HelpCircle,
  },
};

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="animate-message-in flex items-end justify-end gap-2.5">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-sm text-white shadow-sm sm:max-w-[75%]">
          <p className="whitespace-pre-wrap break-words leading-relaxed">
            {message.content}
          </p>
          <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-indigo-100/80">
            {message.mode && (
              <span className="uppercase tracking-wide">{message.mode}</span>
            )}
            <span>{message.timestamp}</span>
          </div>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
          <User className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    );
  }

  const labelStyle = message.classification
    ? LABEL_CONFIG[message.classification]
    : null;
  const LabelIcon = labelStyle?.icon;

  return (
    <div className="animate-message-in flex items-start gap-2.5">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          message.isError
            ? 'bg-rose-100 text-rose-700'
            : 'bg-slate-900 text-white'
        }`}
      >
        {message.isError ? (
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Bot className="h-4 w-4" aria-hidden="true" />
        )}
      </div>

      <div
        className={`max-w-[88%] rounded-2xl rounded-tl-sm border px-4 py-3 shadow-xs sm:max-w-[78%] ${
          message.isError
            ? 'border-rose-200 bg-rose-50 text-rose-900'
            : 'border-slate-200 bg-white text-slate-800'
        }`}
      >
        {/* Classification & Support Badges */}
        {!message.isError && message.classification && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {labelStyle && LabelIcon && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${labelStyle.bg} ${labelStyle.text} ${labelStyle.border}`}
              >
                <LabelIcon className="h-3 w-3" aria-hidden="true" />
                {message.classification}
              </span>
            )}

            {typeof message.isSupported === 'boolean' && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  message.isSupported
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                {message.isSupported ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Supported
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    Unsupported information detected
                  </>
                )}
              </span>
            )}
          </div>
        )}

        {/* Reply Content */}
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {message.content}
        </p>

        {/* Unsupported / Missing Policy Details */}
        {message.unsupportedDetails && message.unsupportedDetails.length > 0 && (
          <div
            className={`mt-2.5 rounded-xl border px-3 py-2 text-xs ${
              message.isSupported
                ? 'border-slate-200 bg-slate-50 text-slate-600'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {message.isSupported
                  ? 'Not stated in official library rules:'
                  : 'Unsupported details flagged:'}
              </span>
            </div>
            <ul className="mt-1 list-disc pl-5 space-y-0.5">
              {message.unsupportedDetails.map((detail, idx) => (
                <li key={`${detail}-${idx}`}>{detail}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>{message.mode ? `Mode: ${message.mode}` : ''}</span>
          <span>{message.timestamp}</span>
        </div>
      </div>
    </div>
  );
}
