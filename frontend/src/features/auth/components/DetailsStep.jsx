import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Alert, Button, Input } from '../../../components/ui/index.js';
import { applyFieldErrors, errorMessage } from '../../../lib/apiError.js';
import { useRegisterCompleteMutation } from '../api.js';
import { detailsFormSchema, inviteDetailsFormSchema } from '../schemas.js';

const ROLE_CHOICES = [
  {
    value: 'seeker',
    title: 'I need care',
    text: 'Find verified carers for a family member or yourself.',
  },
  {
    value: 'provider',
    title: 'I provide care',
    text: 'Offer your care services to families nearby.',
  },
];

/** Step 3: name, phone, password and (for public sign-up) the role. */
export default function DetailsStep({ registrationToken, askRole = true, onDone }) {
  const [complete, { isLoading, error }] = useRegisterCompleteMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(askRole ? detailsFormSchema : inviteDetailsFormSchema),
    defaultValues: { name: '', phone: '+91', password: '', confirmPassword: '' },
  });

  async function onSubmit({ confirmPassword: _confirm, ...values }) {
    try {
      const { user } = await complete({ registrationToken, ...values }).unwrap();
      onDone(user);
    } catch (err) {
      applyFieldErrors(err, setError, ['name', 'phone', 'password', 'role']);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {askRole && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-slate-700">
            How will you use CareConnect?
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {ROLE_CHOICES.map((choice) => (
              <label
                key={choice.value}
                className="flex cursor-pointer flex-col gap-1 rounded-xl border border-slate-300 p-3 has-[:checked]:border-blue-900 has-[:checked]:bg-blue-50"
              >
                <span className="flex items-center gap-2 font-semibold text-blue-950">
                  <input type="radio" value={choice.value} {...register('role')} />
                  {choice.title}
                </span>
                <span className="text-xs text-slate-600">{choice.text}</span>
              </label>
            ))}
          </div>
          {errors.role && (
            <p role="alert" className="text-sm text-red-600">
              {errors.role.message}
            </p>
          )}
        </fieldset>
      )}
      <Input
        label="Full name"
        autoComplete="name"
        required
        error={errors.name?.message}
        {...register('name')}
      />
      <Input
        label="Mobile number"
        type="tel"
        autoComplete="tel"
        hint="International format, e.g. +919876543210"
        required
        error={errors.phone?.message}
        {...register('phone')}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters with letters and numbers"
        required
        error={errors.password?.message}
        {...register('password')}
      />
      <Input
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        required
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />
      {error && error.status !== 400 && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Button type="submit" loading={isLoading}>
        Create account
      </Button>
    </form>
  );
}
