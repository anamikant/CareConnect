import { labelFor } from '@careconnect/shared';
import { cn } from '../../../lib/cn.js';

/** Pill tabs to filter a list by status; `''` means all. */
export default function StatusTabs({ values, value, onChange, all = true }) {
  const options = all ? ['', ...values] : values;
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option || 'all'}
          role="tab"
          type="button"
          aria-selected={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'rounded-full px-4 py-1.5 text-sm font-medium',
            value === option
              ? 'bg-blue-900 text-white'
              : 'bg-white text-blue-900 ring-1 ring-blue-200',
          )}
        >
          {option ? labelFor(option) : 'All'}
        </button>
      ))}
    </div>
  );
}
