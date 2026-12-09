import { cn } from '../../lib/cn.js';

export default function Card({ as: Tag = 'section', title, actions, className, children }) {
  return (
    <Tag className={cn('rounded-2xl border border-slate-200 bg-white p-6 shadow-sm', className)}>
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold text-slate-900">{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </Tag>
  );
}
