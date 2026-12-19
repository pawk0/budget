import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useId, useState } from 'react';
import { type Control, Controller, type Resolver, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import {
  getAccountGroupsOptions,
  getCurrenciesOptions,
  getMeOptions,
} from '@/api/@tanstack/react-query.gen';
import { createAccountGroup, createBankAccount, updateBankAccount } from '@/api/sdk.gen';
import type { AccountKind, BankAccountCreate, BankAccountResponse } from '@/api/types.gen';
import { zAccountGroupCreate, zAccountKind, zBankAccountCreate } from '@/api/zod.gen';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/lib/api';
import { ACCOUNT_GROUP_QUERIES, ACCOUNT_QUERIES, invalidate } from '@/lib/queries';
import { byName } from '@/lib/sort';
import { describeIssue } from '@/lib/validation';

interface AccountDialogProps {
  /** The account to edit; without one, the dialog creates an account. */
  account?: BankAccountResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Creates or edits a bank account, and creates its group on the way if the user asks for a new one. */
export function AccountDialog({ account, trigger }: AccountDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{account ? `Edit ${account.name}` : 'New account'}</DialogTitle>
          <DialogDescription>
            Where money is kept or owed: a bank account, cash, a card or a loan.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <AccountForm
          account={account}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The group select's value for a group to create with the account. */
const NEW_GROUP = 'new';

/** The form's fields. Selects hold ids as strings, as select elements do. */
interface AccountFormValues {
  name: string;
  /** A group's id, or NEW_GROUP. */
  group: string;
  newGroupName: string;
  currency: string;
  kind: AccountKind;
  isIncludedInTotal: boolean;
  isHidden: boolean;
  note: string;
}

/** The checks of the generated schemas, as the API checks an account and a group. */
const accountSchema = z.object({
  name: zBankAccountCreate.shape.name,
  group: z.string(),
  newGroupName: z.string(),
  currency: z.string(),
  kind: zAccountKind,
  isIncludedInTotal: z.boolean(),
  isHidden: z.boolean(),
  // Required here, as the field is always there; the API's schema allows leaving it out.
  note: zBankAccountCreate.shape.note.unwrap().unwrap(),
});
const withExistingGroup = zodResolver(accountSchema, { error: describeIssue });
const withNewGroup = zodResolver(
  accountSchema.extend({ newGroupName: zAccountGroupCreate.shape.name }),
  { error: describeIssue },
);

/** The new group's name is checked only when there is to be a new group. */
const resolver: Resolver<AccountFormValues> = (values, context, options) =>
  (values.group === NEW_GROUP ? withNewGroup : withExistingGroup)(values, context, options);

interface AccountFormProps {
  account: BankAccountResponse | undefined;
  onSaved: () => void;
}

function AccountForm({ account, onSaved }: AccountFormProps) {
  const queryClient = useQueryClient();
  const { data: me } = useSuspenseQuery(getMeOptions());
  const { data: groups } = useSuspenseQuery({
    ...getAccountGroupsOptions(),
    select: (data) => data.toSorted(byName),
  });
  const { data: currencies } = useSuspenseQuery({
    ...getCurrenciesOptions(),
    select: (data) => data.toSorted((a, b) => a.iso_code.localeCompare(b.iso_code)),
  });

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<AccountFormValues>({
    resolver,
    defaultValues: account
      ? {
          name: account.name,
          group: String(account.bank_account_group_id),
          newGroupName: '',
          currency: String(account.currency_id),
          kind: account.kind,
          isIncludedInTotal: account.is_included_in_total,
          isHidden: !account.is_visible,
          note: account.note,
        }
      : {
          name: '',
          group: groups[0] ? String(groups[0].id) : NEW_GROUP,
          newGroupName: '',
          currency: String(me.base_currency_id),
          kind: 'own',
          isIncludedInTotal: true,
          isHidden: false,
          note: '',
        },
  });
  const group = useWatch({ control, name: 'group' });

  const save = useMutation({
    mutationFn: async (values: AccountFormValues) => {
      let groupId = Number(values.group);
      if (values.group === NEW_GROUP) {
        const { data: created } = await createAccountGroup({
          body: { name: values.newGroupName },
          throwOnError: true,
        });
        // The group stays even if the account then cannot be saved: choose it in the form, so
        // that trying again does not create another.
        await invalidate(queryClient, ACCOUNT_GROUP_QUERIES);
        setValue('group', String(created.id));
        groupId = created.id;
      }
      const body: BankAccountCreate = {
        name: values.name,
        bank_account_group_id: groupId,
        currency_id: Number(values.currency),
        kind: values.kind,
        is_included_in_total: values.isIncludedInTotal,
        is_visible: !values.isHidden,
        note: values.note,
      };
      const { data } = account
        ? await updateBankAccount({ path: { account_id: account.id }, body, throwOnError: true })
        : await createBankAccount({ body, throwOnError: true });
      return data;
    },
    // The page shows the change by the time the dialog closes.
    onSuccess: async () => {
      await invalidate(queryClient, ACCOUNT_QUERIES);
      onSaved();
    },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        void handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <FormField label="Name" error={errors.name?.message}>
        {(controlProps) => <Input {...controlProps} {...register('name')} />}
      </FormField>

      {/* With no group yet there is nothing to choose: the account starts the first one. */}
      {groups.length > 0 && (
        <FormField label="Group" error={errors.group?.message}>
          {(controlProps) => (
            <Controller
              control={control}
              name="group"
              render={({ field }) => (
                <NativeSelect {...controlProps} {...field}>
                  {groups.map(({ id, name }) => (
                    <NativeSelectOption key={id} value={String(id)}>
                      {name}
                    </NativeSelectOption>
                  ))}
                  <NativeSelectOption value={NEW_GROUP}>New group…</NativeSelectOption>
                </NativeSelect>
              )}
            />
          )}
        </FormField>
      )}
      {group === NEW_GROUP && (
        <FormField
          label={groups.length > 0 ? 'New group' : 'Group'}
          hint="Groups gather accounts, such as Banks, Cash or Loans."
          error={errors.newGroupName?.message}
        >
          {(controlProps) => <Input {...controlProps} {...register('newGroupName')} />}
        </FormField>
      )}

      <FormField label="Currency" error={errors.currency?.message}>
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

      <KindField control={control} />

      <CheckboxField
        control={control}
        name="isIncludedInTotal"
        label="Count in net worth"
        hint="Leave out money that is not yours to spend, such as a deposit held for someone."
      />
      <CheckboxField
        control={control}
        name="isHidden"
        label="Hide from the list of accounts"
        hint="For an account no longer in use; its history stays."
      />

      <FormField label="Note" error={errors.note?.message}>
        {(controlProps) => <Textarea {...controlProps} {...register('note')} />}
      </FormField>

      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={save.isPending}>
          {account ? 'Save' : 'Create account'}
        </Button>
      </DialogFooter>
    </form>
  );
}

const KINDS: readonly { value: AccountKind; label: string; hint: string }[] = [
  { value: 'own', label: 'Own money', hint: 'A current or savings account, cash, or a card.' },
  { value: 'loan', label: 'Loan', hint: 'What you owe on a loan or an instalment purchase.' },
];

function KindField({ control }: { control: Control<AccountFormValues> }) {
  const id = useId();

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm leading-none font-medium">Kind</legend>
      <Controller
        control={control}
        name="kind"
        render={({ field }) => (
          <RadioGroup
            ref={field.ref}
            name={field.name}
            value={field.value}
            onValueChange={(value) => {
              field.onChange(zAccountKind.parse(value));
            }}
          >
            {KINDS.map(({ value, label, hint }) => (
              <div key={value} className="flex items-start gap-3">
                <RadioGroupItem
                  id={`${id}-${value}`}
                  value={value}
                  aria-describedby={`${id}-${value}-hint`}
                />
                <div className="grid gap-1">
                  <Label htmlFor={`${id}-${value}`}>{label}</Label>
                  <p id={`${id}-${value}-hint`} className="text-sm text-muted-foreground">
                    {hint}
                  </p>
                </div>
              </div>
            ))}
          </RadioGroup>
        )}
      />
    </fieldset>
  );
}

interface CheckboxFieldProps {
  control: Control<AccountFormValues>;
  name: 'isIncludedInTotal' | 'isHidden';
  label: string;
  hint: string;
}

function CheckboxField({ control, name, label, hint }: CheckboxFieldProps) {
  const id = useId();

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div className="flex items-start gap-3">
          <Checkbox
            id={id}
            ref={field.ref}
            name={field.name}
            checked={field.value}
            onCheckedChange={(checked) => {
              field.onChange(checked === true);
            }}
            onBlur={field.onBlur}
            aria-describedby={`${id}-hint`}
          />
          <div className="grid gap-1">
            <Label htmlFor={id}>{label}</Label>
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">
              {hint}
            </p>
          </div>
        </div>
      )}
    />
  );
}
