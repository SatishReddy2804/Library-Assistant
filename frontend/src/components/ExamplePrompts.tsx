import { HelpCircle, Receipt, RefreshCw } from 'lucide-react';

interface ExamplePromptsProps {
  onSelect: (question: string) => void;
  disabled?: boolean;
}

const EXAMPLES = [
  {
    text: 'Can I renew my book?',
    category: 'Renewal',
    icon: RefreshCw,
  },
  {
    text: 'How much is my fine?',
    category: 'Fine',
    icon: Receipt,
  },
  {
    text: 'Is the library open today?',
    category: 'Other',
    icon: HelpCircle,
  },
];

export function ExamplePrompts({
  onSelect,
  disabled = false,
}: ExamplePromptsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-slate-500">Try asking:</span>
      {EXAMPLES.map((example) => {
        const Icon = example.icon;
        return (
          <button
            key={example.text}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(example.text)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
            <span>{example.text}</span>
          </button>
        );
      })}
    </div>
  );
}
