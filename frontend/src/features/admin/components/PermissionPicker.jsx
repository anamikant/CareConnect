import { ALL_PERMISSIONS } from '@careconnect/shared';
import { PERMISSION_LABELS } from '../permissionLabels.js';

/** Controlled checkbox list of admin permissions. */
export default function PermissionPicker({ legend, value, onChange, error }) {
  const toggle = (permission) =>
    onChange(
      value.includes(permission) ? value.filter((p) => p !== permission) : [...value, permission],
    );
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium text-slate-700">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {ALL_PERMISSIONS.map((permission) => (
          <label
            key={permission}
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-blue-900 has-[:checked]:bg-blue-50"
          >
            <input
              type="checkbox"
              checked={value.includes(permission)}
              onChange={() => toggle(permission)}
            />
            {PERMISSION_LABELS[permission] ?? permission}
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
