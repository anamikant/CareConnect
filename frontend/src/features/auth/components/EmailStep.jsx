import { zodResolver } from '@hookform/resolvers/zod';
import { registerStartSchema } from '@careconnect/shared';
import { useForm } from 'react-hook-form';
import { Alert, Button, Input } from '../../../components/ui/index.js';
import { applyFieldErrors, errorMessage } from '../../../lib/apiError.js';
import { useRegisterStartMutation } from '../api.js';

/** Step 1: the email address. The server always answers 202, whether or not it is registered. */
export default function EmailStep({ defaultEmail = '', onDone }) {
  const [start, { isLoading, error }] = useRegisterStartMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerStartSchema),
    defaultValues: { email: defaultEmail },
  });

  async function onSubmit(values) {
    try {
      await start(values).unwrap();
      onDone(values.email);
    } catch (err) {
      applyFieldErrors(err, setError, ['email']);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Email address"
        type="email"
        autoComplete="email"
        required
        error={errors.email?.message}
        {...register('email')}
      />
      {error && error.status !== 400 && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Button type="submit" loading={isLoading}>
        Send verification code
      </Button>
    </form>
  );
}
