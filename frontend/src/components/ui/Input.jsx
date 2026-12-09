import { cn } from '../../lib/cn.js';
import FormField from './FormField.jsx';

export const controlClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200 aria-[invalid=true]:border-red-500 disabled:bg-slate-100';

/** Text input with label and inline error. Spread react-hook-form's `register()` into it. */
export default function Input({ label, error, hint, required, className, ...props }) {
  return (
    <FormField label={label} error={error} hint={hint} required={required}>
      {(field) => <input className={cn(controlClass, className)} {...field} {...props} />}
    </FormField>
  );
}
