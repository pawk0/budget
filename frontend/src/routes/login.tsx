import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { z } from 'zod';

import { loginMutation } from '@/api/@tanstack/react-query.gen';
import { AuthCard } from '@/components/auth-card';
import { CredentialsForm } from '@/components/credentials-form';
import { errorMessage } from '@/lib/api';
import { redirectSearch } from '@/lib/redirect';
import { getAccessToken, startSession } from '@/lib/session';

const loginSchema = z.object({ login: z.string().min(1), password: z.string().min(1) });

export const Route = createFileRoute('/login')({
  validateSearch: redirectSearch,
  beforeLoad: async ({ search }) => {
    if (await getAccessToken()) {
      throw redirect({ href: search.redirect ?? '/' });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const signIn = useMutation({
    ...loginMutation(),
    onSuccess: (token) => {
      startSession(token);
      void navigate({ href: search.redirect ?? '/' });
    },
  });

  return (
    <AuthCard
      title="Sign in"
      description="Sign in to your budget."
      footer={
        <p>
          No account yet?{' '}
          <Link to="/register" className="text-foreground underline underline-offset-4">
            Create an account
          </Link>
        </p>
      }
    >
      <CredentialsForm
        schema={loginSchema}
        submitLabel="Sign in"
        pending={signIn.isPending}
        error={signIn.error ? errorMessage(signIn.error) : undefined}
        onSubmit={({ login, password }) => {
          signIn.mutate({ body: { username: login, password } });
        }}
      />
    </AuthCard>
  );
}
