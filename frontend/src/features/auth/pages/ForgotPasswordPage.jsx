import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema } from '@careconnect/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { Alert, Button, Input } from '../../../components/ui/index.js';
import { applyFieldErrors, errorMessage } from '../../../lib/apiError.js';
import { useForgotPasswordMutation, useResetPasswordMutation } from '../api.js';
import AuthCard from '../components/AuthCard.jsx';
import ResendCode from '../components/ResendCode.jsx';
import { resetFormSchema } from '../schemas.js';

function RequestStep({ onSent }) {
  const [forgot, { isLoading, error }] = useForgotPasswordMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit(async (values) => {
        try {
          await forgot(values).unwrap();
          onSent(values.email);
        } catch {
          // Shown through `error`.
        }
      })}
    >
      <Input
        label="Email address"
        type="email"
        autoComplete="email"
        required
        error={errors.email?.message}
        {...register('email')}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Button type="submit" loading={isLoading}>
        Send reset code
      </Button>
    </form>
  );
}

function ResetStep({ email, onDone }) {
  const [reset, { isLoading, error }] = useResetPasswordMutation();
  const [forgot] = useForgotPasswordMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resetFormSchema),
    defaultValues: { code: '', newPassword: '', confirmPassword: '' },
  });
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit(async ({ code, newPassword }) => {
        try {
          await reset({ email, code, newPassword }).unwrap();
          onDone();
        } catch (err) {
          applyFieldErrors(err, setError, ['code', 'newPassword']);
        }
      })}
    >
      <p className="text-sm text-slate-600">
        If <strong>{email}</strong> has an account, we sent it a 6-digit code.
      </p>
      <Input
        label="Reset code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        error={errors.code?.message}
        {...register('code')}
      />
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters with letters and numbers"
        required
        error={errors.newPassword?.message}
        {...register('newPassword')}
      />
      <Input
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        required
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />
      {error && error.status !== 400 && <Alert tone="error">{errorMessage(error)}</Alert>}
      {error?.status === 400 && !errors.code && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Button type="submit" loading={isLoading}>
        Set new password
      </Button>
      <ResendCode onResend={() => forgot({ email })} />
    </form>
  );
}

/** Forgot password: email → code and new password (plan §8.1). */
export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(null);
  return (
    <AuthCard
      title="Reset your password"
      footer={
        <Link to="/login" className="font-semibold text-blue-900 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {email ? (
        <ResetStep
          email={email}
          onDone={() =>
            navigate('/login', {
              replace: true,
              state: { notice: 'Password changed. Sign in with your new password.' },
            })
          }
        />
      ) : (
        <RequestStep onSent={setEmail} />
      )}
    </AuthCard>
  );
}
