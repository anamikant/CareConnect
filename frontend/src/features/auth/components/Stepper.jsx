import { cn } from '../../../lib/cn.js';

/** `steps`: labels; `current`: index. */
export default function Stepper({ steps, current }) {
  return (
    <ol className="mb-6 flex items-center gap-2" aria-label="Progress">
      {steps.map((label, index) => (
        <li
          key={label}
          className="flex flex-1 flex-col items-center gap-1"
          aria-current={index === current ? 'step' : undefined}
        >
          <span
            className={cn(
              'h-1.5 w-full rounded-full',
              index <= current ? 'bg-blue-900' : 'bg-slate-200',
            )}
          />
          <span
            className={cn(
              'text-xs',
              index === current ? 'font-semibold text-blue-900' : 'text-slate-500',
            )}
          >
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}
