import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@careconnect/shared';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { Alert, Button, Input } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { homePathFor } from '../../../lib/roles.js';
import { useLoginMutation } from '../api.js';
import AuthCard from '../components/AuthCard.jsx';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [login, { isLoading, error }] = useLoginMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  async function onSubmit(values) {
    try {
      const { user } = await login(values).unwrap();
      navigate(location.state?.from ?? homePathFor(user), { replace: true });
    } catch {
      // Shown through `error`.
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to continue to CareConnect."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-semibold text-blue-900 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {location.state?.notice && (
        <Alert tone="success" className="mb-4">
          {location.state.notice}
        </Alert>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          required
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.password?.message}
          {...register('password')}
        />
        <div className="text-right text-sm">
          <Link to="/forgot-password" className="text-blue-900 hover:underline">
            Forgot password?
          </Link>
        </div>
        {error && <Alert tone="error">{errorMessage(error)}</Alert>}
        <Button type="submit" loading={isLoading}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
