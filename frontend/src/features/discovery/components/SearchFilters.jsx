import {
  DAYS_OF_WEEK,
  LANGUAGES,
  labelFor,
  SERVICE_TYPES,
  SPECIALIZATIONS,
} from '@careconnect/shared';
import { useForm } from 'react-hook-form';
import { Button, Input, Select } from '../../../components/ui/index.js';

const options = (codes) => codes.map((value) => ({ value, label: labelFor(value) }));
const RADII = [5, 10, 25, 50, 100].map((km) => ({ value: String(km), label: `${km} km` }));
const DAYS = DAYS_OF_WEEK.map((label, value) => ({ value: String(value), label }));

/** Search filters; submitting writes them into the URL. */
export default function SearchFilters({ values, onApply }) {
  const { register, handleSubmit, reset, setError, formState } = useForm({
    defaultValues: values,
    values,
  });

  const submit = handleSubmit((form) => {
    if (form.minRate && form.maxRate && Number(form.minRate) > Number(form.maxRate)) {
      setError('minRate', { message: 'The minimum must not be above the maximum' });
      return;
    }
    onApply(form);
  });

  const clear = () => {
    const empty = Object.fromEntries(Object.keys(values).map((key) => [key, '']));
    reset(empty);
    onApply(empty);
  };

  return (
    <form
      onSubmit={submit}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      aria-label="Search filters"
    >
      <Select label="Distance" placeholder="10 km" options={RADII} {...register('radiusKm')} />
      <Select
        label="Specialization"
        placeholder="Any"
        options={options(SPECIALIZATIONS)}
        {...register('specialization')}
      />
      <Select
        label="Service"
        placeholder="Any"
        options={options(SERVICE_TYPES)}
        {...register('serviceType')}
      />
      <Select
        label="Language"
        placeholder="Any"
        options={options(LANGUAGES)}
        {...register('language')}
      />
      <Input
        label="Min rate (₹/h)"
        inputMode="numeric"
        error={formState.errors.minRate?.message}
        {...register('minRate')}
      />
      <Input label="Max rate (₹/h)" inputMode="numeric" {...register('maxRate')} />
      <Input
        label="Min experience (years)"
        type="number"
        min={0}
        max={60}
        {...register('minExperience')}
      />
      <Select
        label="Available on"
        placeholder="Any day"
        options={DAYS}
        {...register('availableDay')}
      />
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4 lg:justify-end">
        <Button variant="ghost" onClick={clear}>
          Clear
        </Button>
        <Button type="submit">Search</Button>
      </div>
    </form>
  );
}
