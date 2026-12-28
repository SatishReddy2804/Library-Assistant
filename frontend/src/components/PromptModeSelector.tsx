import { Sparkles, Zap } from 'lucide-react';
import { PromptMode } from '../types/chat';

interface PromptModeSelectorProps {
  mode: PromptMode;
  onChange: (mode: PromptMode) => void;
  disabled?: boolean;
}

export function PromptModeSelector({
  mode,
  onChange,
  disabled = false,
}: PromptModeSelectorProps) {
  return (
    <div
      className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1"
      role="group"
      aria-label="Prompting mode selector"
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange('few-shot')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50 ${
          mode === 'few-shot'
            ? 'bg-white text-indigo-700 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Uses representative demonstration examples for classification and response formatting"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        Few-shot
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange('zero-shot')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50 ${
          mode === 'zero-shot'
            ? 'bg-white text-indigo-700 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Follows system instructions and official rules without demonstration examples"
      >
        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
        Zero-shot
      </button>
    </div>
  );
}
