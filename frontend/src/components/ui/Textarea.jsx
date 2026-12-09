import { cn } from '../../lib/cn.js';
import FormField from './FormField.jsx';
import { controlClass } from './Input.jsx';

export default function Textarea({ label, error, hint, required, className, rows = 4, ...props }) {
  return (
    <FormField label={label} error={error} hint={hint} required={required}>
      {(field) => (
        <textarea rows={rows} className={cn(controlClass, className)} {...field} {...props} />
      )}
    </FormField>
  );
}
