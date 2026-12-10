import { DAYS_OF_WEEK } from '@careconnect/shared';
import { Button } from '../../../components/ui/index.js';
import { controlClass } from '../../../components/ui/Input.jsx';

const WEEKDAYS = [1, 2, 3, 4, 5];

/** Weekly time slots, edited as plain state: `[{ dayOfWeek, startTime, endTime }]`. */
export default function AvailabilityEditor({ slots, onChange, errors = {} }) {
  const update = (index, key, value) =>
    onChange(
      slots.map((slot, i) =>
        i === index ? { ...slot, [key]: key === 'dayOfWeek' ? Number(value) : value } : slot,
      ),
    );

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium text-slate-700">Weekly availability</legend>
      {slots.length === 0 && (
        <p className="text-sm text-slate-500">Add the times you can usually work.</p>
      )}
      {slots.map((slot, index) => (
        <div key={index} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            Day
            <select
              className={controlClass}
              value={slot.dayOfWeek}
              onChange={(e) => update(index, 'dayOfWeek', e.target.value)}
            >
              {DAYS_OF_WEEK.map((day, value) => (
                <option key={day} value={value}>
                  {day}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            From
            <input
              type="time"
              className={controlClass}
              value={slot.startTime}
              onChange={(e) => update(index, 'startTime', e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            To
            <input
              type="time"
              className={controlClass}
              value={slot.endTime}
              onChange={(e) => update(index, 'endTime', e.target.value)}
            />
          </label>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(slots.filter((_, i) => i !== index))}
          >
            Remove
          </Button>
          {errors[index] && (
            <p role="alert" className="w-full text-sm text-red-600">
              {errors[index]}
            </p>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            onChange([...slots, { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }])
          }
        >
          Add a time slot
        </Button>
        {slots.length === 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange(
                WEEKDAYS.map((dayOfWeek) => ({ dayOfWeek, startTime: '09:00', endTime: '17:00' })),
              )
            }
          >
            Weekdays 9:00–17:00
          </Button>
        )}
      </div>
    </fieldset>
  );
}
