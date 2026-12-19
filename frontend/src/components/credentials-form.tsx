import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export interface Credentials {
  login: string;
  password: string;
}

interface CredentialsFormProps {
  /** Checks the fields before they are sent, e.g. the schema generated from the API's. */
  schema: z.ZodType<Credentials, Credentials>;
  submitLabel: string;
  /** Lets password managers offer a new password rather than fill in the saved one. */
  newPassword?: boolean;
  loginHint?: string;
  pending: boolean;
  /** Why the last submission failed, from the API. */
  error: string | undefined;
  onSubmit: (credentials: Credentials) => void;
}

/** Messages for the checks of the generated schemas, which come without their own. */
function describeIssue(issue: z.core.$ZodRawIssue): string | undefined {
  switch (issue.code) {
    case 'too_small':
      return issue.minimum === 1 ? 'Required' : `At least ${String(issue.minimum)} characters`;
    case 'too_big':
      return `At most ${String(issue.maximum)} characters`;
    case 'invalid_format':
      return 'Not in the expected format';
    default:
      return undefined;
  }
}

/** A login and password, for signing in or creating an account. */
export function CredentialsForm({
  schema,
  submitLabel,
  newPassword = false,
  loginHint,
  pending,
  error,
  onSubmit,
}: CredentialsFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Credentials>({
    resolver: zodResolver(schema, { error: describeIssue }),
    defaultValues: { login: '', password: '' },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormField label="Login" hint={loginHint} error={errors.login?.message}>
        {(control) => (
          <Input
            autoComplete="username"
            autoCapitalize="none"
            {...control}
            {...register('login')}
          />
        )}
      </FormField>
      <FormField label="Password" error={errors.password?.message}>
        {(control) => (
          <Input
            type="password"
            autoComplete={newPassword ? 'new-password' : 'current-password'}
            {...control}
            {...register('password')}
          />
        )}
      </FormField>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
