import { useFieldArray } from 'react-hook-form';
import { Button } from '../../../components/ui/index.js';
import { controlClass } from '../../../components/ui/Input.jsx';
import { fieldError } from '../hooks/useStepForm.js';

const emptyToNull = (value) => (value === '' ? null : value);

/**
 * Editable list of small records (work history, qualifications, certifications). `columns`:
 * `[{ key, label, placeholder?, optional? }]`; optional fields send null when left empty.
 */
export default function RepeatableList({ form, name, legend, columns, addLabel, max = 20 }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name });
  const errors = form.formState.errors;
  const blank = Object.fromEntries(
    columns.map((column) => [column.key, column.optional ? null : '']),
  );

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium text-slate-700">{legend}</legend>
      {fields.length === 0 && <p className="text-sm text-slate-500">Nothing added yet.</p>}
      {fields.map((item, index) => (
        <div
          key={item.id}
          className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2"
        >
          {columns.map((column) => {
            const path = `${name}.${index}.${column.key}`;
            const message = fieldError(errors, path);
            return (
              <label key={column.key} className="flex flex-col gap-1 text-xs text-slate-600">
                {column.label}
                <input
                  className={controlClass}
                  placeholder={column.placeholder}
                  aria-invalid={message ? true : undefined}
                  {...form.register(
                    path,
                    column.optional ? { setValueAs: emptyToNull } : undefined,
                  )}
                />
                {message && (
                  <span role="alert" className="text-red-600">
                    {message}
                  </span>
                )}
              </label>
            );
          })}
          <div className="sm:col-span-2">
            <Button variant="ghost" size="sm" onClick={() => remove(index)}>
              Remove
            </Button>
          </div>
        </div>
      ))}
      {fields.length < max && (
        <div>
          <Button variant="secondary" size="sm" onClick={() => append(blank)}>
            {addLabel}
          </Button>
        </div>
      )}
    </fieldset>
  );
}
