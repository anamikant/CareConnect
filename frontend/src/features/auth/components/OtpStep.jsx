import { zodResolver } from '@hookform/resolvers/zod';
import { emailSchema, otpCodeSchema } from '@careconnect/shared';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert, Button, Input } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { useRegisterStartMutation, useRegisterVerifyMutation } from '../api.js';
import ResendCode from './ResendCode.jsx';

const codeOnly = z.object({ code: otpCodeSchema });
const withEmail = z.object({ email: emailSchema, code: otpCodeSchema });

/**
 * Step 2: the 6-digit code. For admin invites (`purpose='admin_invite'`) the invitee also types
 * their email, and there is no resend button (an admin re-sends the invite).
 */
export default function OtpStep({ email, purpose = 'register', onVerified, onBack }) {
  const askEmail = !email;
  const [verify, { isLoading, error }] = useRegisterVerifyMutation();
  const [start] = useRegisterStartMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(askEmail ? withEmail : codeOnly),
    defaultValues: { code: '' },
  });

  async function onSubmit(values) {
    const target = email ?? values.email;
    try {
      const { registrationToken } = await verify({
        email: target,
        code: values.code,
        purpose,
      }).unwrap();
      onVerified({ registrationToken, email: target });
    } catch {
      // Shown through `error`.
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {askEmail ? (
        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          required
          error={errors.email?.message}
          {...register('email')}
        />
      ) : (
        <p className="text-sm text-slate-600">
          We sent a 6-digit code to <strong>{email}</strong>. It expires in 10 minutes.
        </p>
      )}
      <Input
        label="Verification code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        error={errors.code?.message}
        {...register('code')}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Button type="submit" loading={isLoading}>
        Verify code
      </Button>
      {!askEmail && purpose === 'register' && <ResendCode onResend={() => start({ email })} />}
      {onBack && (
        <Button variant="ghost" size="sm" onClick={onBack}>
          Use a different email
        </Button>
      )}
    </form>
  );
}
