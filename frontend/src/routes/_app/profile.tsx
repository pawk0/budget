import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { getCurrenciesOptions, getMeOptions } from '@/api/@tanstack/react-query.gen';
import { changePassword, updateMe } from '@/api/sdk.gen';
import type { UserResponse } from '@/api/types.gen';
import { zUserCreate } from '@/api/zod.gen';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { errorMessage } from '@/lib/api';
import { invalidate, invalidateAll } from '@/lib/queries';
import { describeIssue } from '@/lib/validation';

export const Route = createFileRoute('/_app/profile')({
  loader: async ({ context: { queryClient } }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...getMeOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
    ]);
  },
  component: ProfilePage,
});

function ProfilePage() {
  const { data: me } = useSuspenseQuery(getMeOptions());

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Profile</h1>
      <div className="mt-6 grid gap-6">
        <LoginSection me={me} />
        <BaseCurrencySection me={me} />
        <PasswordSection me={me} />
      </div>
    </div>
  );
}

interface ProfileSectionProps {
  title: string;
  description: ReactNode;
  children: ReactNode;
}

/** A part of the profile, with a form of its own. */
function ProfileSection({ title, description, children }: ProfileSectionProps) {
  return (
    <Card>
      <CardHeader>
        <h2 className="leading-none font-semibold">{title}</h2>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** What a form says once it has saved, or why it could not. */
function Outcome({ done, error }: { done: string | undefined; error: unknown }) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {errorMessage(error)}
      </p>
    );
  }
  return (
    // Always there, so that screen readers announce what is put in it.
    <p role="status" className="text-sm text-muted-foreground empty:hidden">
      {done}
    </p>
  );
}

function LoginSection({ me }: { me: UserResponse }) {
  const queryClient = useQueryClient();
  const [done, setDone] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(z.object({ login: zUserCreate.shape.login }), { error: describeIssue }),
    defaultValues: { login: me.login },
  });
  const save = useMutation({
    mutationFn: async (login: string) => {
      const { data } = await updateMe({ body: { login }, throwOnError: true });
      return data;
    },
    onMutate: () => {
      setDone(undefined);
    },
    onSuccess: async (user) => {
      await invalidate(queryClient, ['getMe']);
      setDone(`Your login is now ${user.login}.`);
    },
  });

  return (
    <ProfileSection title="Login" description="What you sign in with.">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          void handleSubmit(({ login }) => {
            save.mutate(login);
          })(event);
        }}
      >
        <FormField
          label="Login"
          hint="Letters, digits and underscores, starting with a letter or digit; kept in lower case."
          error={errors.login?.message}
        >
          {(control) => (
            <Input
              autoComplete="username"
              autoCapitalize="none"
              {...control}
              {...register('login')}
            />
          )}
        </FormField>
        <Outcome done={done} error={save.error} />
        <Button type="submit" className="justify-self-start" disabled={save.isPending}>
          Change login
        </Button>
      </form>
    </ProfileSection>
  );
}

function BaseCurrencySection({ me }: { me: UserResponse }) {
  const queryClient = useQueryClient();
  const [done, setDone] = useState<string>();
  // A custom currency cannot be the base.
  const { data: currencies } = useSuspenseQuery({
    ...getCurrenciesOptions(),
    select: (data) =>
      data
        .filter(({ is_custom }) => !is_custom)
        .toSorted((a, b) => a.iso_code.localeCompare(b.iso_code)),
  });
  const { control, handleSubmit } = useForm({
    defaultValues: { currency: String(me.base_currency_id) },
  });
  const save = useMutation({
    mutationFn: async (currencyId: number) => {
      await updateMe({ body: { base_currency_id: currencyId }, throwOnError: true });
      return currencies.find(({ id }) => id === currencyId)?.iso_code;
    },
    onMutate: () => {
      setDone(undefined);
    },
    // Every total, and every rate, is in the base currency.
    onSuccess: async (isoCode) => {
      await invalidateAll(queryClient);
      setDone(`Totals are now in ${isoCode ?? 'the new currency'}.`);
    },
  });

  return (
    <ProfileSection
      title="Base currency"
      description={
        <>
          Totals are in it, and the rates of your other{' '}
          <Link to="/settings/currencies" className="underline underline-offset-4">
            currencies
          </Link>
          . When it changes, their rates in the new one are worked out from those you entered, so
          past amounts keep their value.
        </>
      }
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          void handleSubmit(({ currency }) => {
            save.mutate(Number(currency));
          })(event);
        }}
      >
        <FormField label="Base currency">
          {(controlProps) => (
            <Controller
              control={control}
              name="currency"
              render={({ field }) => (
                <NativeSelect {...controlProps} {...field}>
                  {currencies.map(({ id, iso_code, name }) => (
                    <NativeSelectOption key={id} value={String(id)}>
                      {iso_code} – {name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
            />
          )}
        </FormField>
        <Outcome done={done} error={save.error} />
        <Button type="submit" className="justify-self-start" disabled={save.isPending}>
          Change base currency
        </Button>
      </form>
    </ProfileSection>
  );
}

const passwordSchema = z
  .object({
    current: z.string().min(1),
    new: zUserCreate.shape.password,
    repeated: z.string(),
  })
  .refine((values) => values.repeated === values.new, {
    path: ['repeated'],
    error: 'Not the same as the new password',
  });

function PasswordSection({ me }: { me: UserResponse }) {
  const [done, setDone] = useState<string>();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(passwordSchema, { error: describeIssue }),
    defaultValues: { current: '', new: '', repeated: '' },
  });
  const save = useMutation({
    mutationFn: async (values: z.output<typeof passwordSchema>) => {
      await changePassword({
        body: { current_password: values.current, new_password: values.new },
        throwOnError: true,
      });
    },
    onMutate: () => {
      setDone(undefined);
    },
    onSuccess: () => {
      reset();
      setDone('Your password has been changed, and you have been signed out everywhere else.');
    },
  });

  return (
    <ProfileSection
      title="Password"
      description="Changing it signs you out everywhere else, such as on another device."
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          void handleSubmit((values) => {
            save.mutate(values);
          })(event);
        }}
      >
        {/* For password managers, which save the new password with the login it is for. */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={me.login}
          readOnly
          hidden
        />
        <FormField label="Current password" error={errors.current?.message}>
          {(control) => (
            <Input
              type="password"
              autoComplete="current-password"
              {...control}
              {...register('current')}
            />
          )}
        </FormField>
        <FormField label="New password" error={errors.new?.message}>
          {(control) => (
            <Input type="password" autoComplete="new-password" {...control} {...register('new')} />
          )}
        </FormField>
        <FormField label="New password again" error={errors.repeated?.message}>
          {(control) => (
            <Input
              type="password"
              autoComplete="new-password"
              {...control}
              {...register('repeated')}
            />
          )}
        </FormField>
        <Outcome done={done} error={save.error} />
        <Button type="submit" className="justify-self-start" disabled={save.isPending}>
          Change password
        </Button>
      </form>
    </ProfileSection>
  );
}
