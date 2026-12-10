import { labelFor } from '@careconnect/shared';

/** Checkbox list bound to one react-hook-form field (an array of codes). */
export default function CheckboxGroup({ legend, options, register, name, error, columns = 2 }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium text-slate-700">{legend}</legend>
      <div className={`grid gap-2 ${columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {options.map((code) => (
          <label
            key={code}
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-blue-900 has-[:checked]:bg-blue-50"
          >
            <input type="checkbox" value={code} {...register(name)} />
            {labelFor(code)}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </fieldset>
  );
}
