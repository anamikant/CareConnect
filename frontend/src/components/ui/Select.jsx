import { cn } from '../../lib/cn.js';
import FormField from './FormField.jsx';
import { controlClass } from './Input.jsx';

/** `options`: `[{ value, label }]`. */
export default function Select({
  label,
  error,
  hint,
  required,
  options,
  placeholder,
  className,
  ...props
}) {
  return (
    <FormField label={label} error={error} hint={hint} required={required}>
      {(field) => (
        <select className={cn(controlClass, className)} {...field} {...props}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}
