import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Controller, type Resolver, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { getBankAccountsOptions } from '@/api/@tanstack/react-query.gen';
import { createTransfer, updateTransfer } from '@/api/sdk.gen';
import type { TransferCreate, TransferResponse } from '@/api/types.gen';
import { zTransferCreate } from '@/api/zod.gen';
import { AccountOptions } from '@/components/accounts/account-options';
import { FormField } from '@/components/form-field';
import { TagsField } from '@/components/tags';
import { Button } from '@/components/ui/button';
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
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useAccountOrder } from '@/lib/accounts';
import { errorMessage } from '@/lib/api';
import { useCurrencyCode } from '@/lib/currencies';
import { dayOf, startOf, today } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import { invalidate, TRANSFER_QUERIES } from '@/lib/queries';
import { saveTags, tagValues, type TagValues, zTagFields } from '@/lib/tags';
import { describeIssue, zAmountInput, zDayInput } from '@/lib/validation';

interface TransferDialogProps {
  /** The transfer to edit; without one, the dialog records a new transfer. */
  transfer?: TransferResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Records or edits a transfer between two of the user's accounts, and creates new tags it names. */
export function TransferDialog({ transfer, trigger }: TransferDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{transfer ? 'Edit transfer' : 'New transfer'}</DialogTitle>
          <DialogDescription>
            Money moved between two of your accounts, such as into savings or onto a loan.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <TransferForm
          transfer={transfer}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The form's fields. Selects hold ids as strings, as select elements do. */
interface TransferFormValues extends TagValues {
  from: string;
  to: string;
  date: string;
  /** In the currency of the account it comes from. */
  amount: string;
  /** In the currency of the account it goes to, when that is another. */
  receivedAmount: string;
  note: string;
}

const transferSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  date: zDayInput,
  amount: zAmountInput,
  // Required here, as the field is always there; the API's schema allows leaving it out.
  note: zTransferCreate.shape.note.unwrap().unwrap(),
  ...zTagFields,
});

interface TransferFormProps {
  transfer: TransferResponse | undefined;
  onSaved: () => void;
}

function TransferForm({ transfer, onSaved }: TransferFormProps) {
  const queryClient = useQueryClient();
  const currencyCode = useCurrencyCode();
  const inOrder = useAccountOrder();
  const { data: allAccounts } = useSuspenseQuery(getBankAccountsOptions());
  // Hidden accounts are left out, unless the transfer is already from or to one.
  const accounts = inOrder(
    allAccounts.filter(
      ({ id, is_visible }) =>
        is_visible || id === transfer?.from_account_id || id === transfer?.to_account_id,
    ),
  );

  const currencyOf = (accountId: string): number => {
    const found = allAccounts.find(({ id }) => id === Number(accountId));
    if (!found) {
      throw new Error(`Account ${accountId} is not one of the user's`);
    }
    return found.currency_id;
  };
  const sameCurrency = (values: Pick<TransferFormValues, 'from' | 'to'>) =>
    currencyOf(values.from) === currencyOf(values.to);

  /** The amount received is asked for, and checked, only in another currency. */
  const resolver: Resolver<TransferFormValues> = (values, context, options) =>
    zodResolver(
      transferSchema
        .extend({ receivedAmount: sameCurrency(values) ? z.string() : zAmountInput })
        .refine(({ from, to }) => from !== to, {
          path: ['to'],
          error: 'Choose another account than the one the money comes from',
        }),
      { error: describeIssue },
    )(values, context, options);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<TransferFormValues>({
    resolver,
    defaultValues: transfer
      ? {
          from: String(transfer.from_account_id),
          to: String(transfer.to_account_id),
          date: dayOf(transfer.transfer_date),
          amount: transfer.amount_in_source_currency,
          receivedAmount: transfer.amount_in_destination_currency,
          ...tagValues(transfer.tag_ids),
          note: transfer.note,
        }
      : {
          from: accounts[0] ? String(accounts[0].id) : '',
          to: accounts[1] ? String(accounts[1].id) : '',
          date: today(),
          amount: '',
          receivedAmount: '',
          ...tagValues(),
          note: '',
        },
  });
  const [from, to, chosenTags, newTags] = useWatch({
    control,
    name: ['from', 'to', 'tags', 'newTags'],
  });

  const save = useMutation({
    mutationFn: async (values: TransferFormValues) => {
      const amount = parseAmount(values.amount);
      const tagIds = await saveTags(queryClient, values, ({ tags, newTags }) => {
        setValue('tags', tags);
        setValue('newTags', newTags);
      });
      const body: TransferCreate = {
        from_account_id: Number(values.from),
        to_account_id: Number(values.to),
        amount_in_source_currency: amount,
        amount_in_destination_currency: sameCurrency(values)
          ? amount
          : parseAmount(values.receivedAmount),
        // On the same day, the time stays as it was, and with it the order of the day's transfers.
        transfer_date:
          transfer && values.date === dayOf(transfer.transfer_date)
            ? transfer.transfer_date
            : startOf(values.date),
        note: values.note,
        tag_ids: tagIds,
      };
      const { data } = transfer
        ? await updateTransfer({ path: { transfer_id: transfer.id }, body, throwOnError: true })
        : await createTransfer({ body, throwOnError: true });
      return data;
    },
    // The list shows the change by the time the dialog closes.
    onSuccess: async () => {
      await invalidate(queryClient, TRANSFER_QUERIES);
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
      {(['from', 'to'] as const).map((name) => (
        <FormField key={name} label={name === 'from' ? 'From' : 'To'} error={errors[name]?.message}>
          {(controlProps) => (
            <Controller
              control={control}
              name={name}
              render={({ field }) => (
                <NativeSelect {...controlProps} {...field}>
                  <AccountOptions accounts={accounts} />
                </NativeSelect>
              )}
            />
          )}
        </FormField>
      ))}

      <FormField label="Date" error={errors.date?.message}>
        {(controlProps) => <Input type="date" {...controlProps} {...register('date')} />}
      </FormField>

      <FormField
        label={`Amount in ${currencyCode(currencyOf(from))}`}
        hint="What left the account it comes from."
        error={errors.amount?.message}
      >
        {(controlProps) => (
          <Input inputMode="decimal" autoComplete="off" {...controlProps} {...register('amount')} />
        )}
      </FormField>
      {!sameCurrency({ from, to }) && (
        <FormField
          label={`Amount received in ${currencyCode(currencyOf(to))}`}
          hint="What the account it goes to was credited, after the exchange."
          error={errors.receivedAmount?.message}
        >
          {(controlProps) => (
            <Input
              inputMode="decimal"
              autoComplete="off"
              {...controlProps}
              {...register('receivedAmount')}
            />
          )}
        </FormField>
      )}

      <TagsField
        value={{ tags: chosenTags, newTags }}
        onChange={({ tags, newTags: created }) => {
          setValue('tags', tags);
          setValue('newTags', created);
        }}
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
          {transfer ? 'Save' : 'Add transfer'}
        </Button>
      </DialogFooter>
    </form>
  );
}
