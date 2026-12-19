import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { createUser, login } from '@/api/sdk.gen';
import { zUserCreate } from '@/api/zod.gen';
import { AuthCard } from '@/components/auth-card';
import { type Credentials, CredentialsForm } from '@/components/credentials-form';
import { errorMessage } from '@/lib/api';
import { startSession } from '@/lib/session';

export const Route = createFileRoute('/register')({
  component: RegisterPage,
});

/** Create the account, then sign in with it. */
async function signUp(credentials: Credentials) {
  await createUser({ body: credentials, throwOnError: true });
  const { data } = await login({
    body: { username: credentials.login, password: credentials.password },
    throwOnError: true,
  });
  return data;
}

function RegisterPage() {
  const navigate = useNavigate();
  const register = useMutation({
    mutationFn: signUp,
    onSuccess: (token) => {
      startSession(token);
      void navigate({ to: '/' });
    },
  });

  return (
    <AuthCard
      title="Create an account"
      description="Choose a login and a password."
      footer={
        <p>
          Have an account?{' '}
          <Link to="/login" className="text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
      }
    >
      <CredentialsForm
        schema={zUserCreate}
        submitLabel="Create account"
        newPassword
        loginHint="Letters, digits and underscores, starting with a letter or digit."
        pending={register.isPending}
        error={register.error ? errorMessage(register.error) : undefined}
        onSubmit={(credentials) => {
          register.mutate(credentials);
        }}
      />
    </AuthCard>
  );
}
