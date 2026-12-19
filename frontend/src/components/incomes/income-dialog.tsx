import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Controller, type Resolver, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import {
  getBankAccountsOptions,
  getCurrenciesOptions,
  getIncomeCategoriesOptions,
} from '@/api/@tanstack/react-query.gen';
import { createIncome, createIncomeCategory, updateIncome } from '@/api/sdk.gen';
import type { IncomeCreate, IncomeResponse } from '@/api/types.gen';
import { zIncomeCategoryCreate, zIncomeCreate } from '@/api/zod.gen';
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
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useAccountOrder } from '@/lib/accounts';
import { errorMessage } from '@/lib/api';
import { categoryPaths } from '@/lib/categories';
import { useCurrencyCode } from '@/lib/currencies';
import { dayOf, startOf, today } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import { INCOME_CATEGORY_QUERIES, INCOME_QUERIES, invalidate } from '@/lib/queries';
import { saveTags, tagValues, type TagValues, zTagFields } from '@/lib/tags';
import { describeIssue, zAmountInput, zDayInput } from '@/lib/validation';

interface IncomeDialogProps {
  /** The income to edit; without one, the dialog records a new income. */
  income?: IncomeResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Records or edits an income, and creates on the way a new category or tags the user names. */
export function IncomeDialog({ income, trigger }: IncomeDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{income ? 'Edit income' : 'New income'}</DialogTitle>
          <DialogDescription>Money received into one of your accounts.</DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <IncomeForm
          income={income}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The category select's value for a category to create with the income. */
const NEW_CATEGORY = 'new';

/** The currency select's value for the account's own currency, whichever account is chosen. */
const ACCOUNT_CURRENCY = 'account';

/** The form's fields. Selects hold ids as strings, as select elements do. */
interface IncomeFormValues extends TagValues {
  account: string;
  /** A category's id, or NEW_CATEGORY. */
  category: string;
  newCategoryName: string;
  date: string;
  /** In the account's currency: what the account was credited. */
  amount: string;
  /** The currency the income was paid in: a currency's id, or ACCOUNT_CURRENCY. */
  currency: string;
  /** In that currency, when it is not the account's. */
  paidAmount: string;
  note: string;
}

const incomeSchema = z.object({
  account: z.string().min(1),
  category: z.string(),
  date: zDayInput,
  amount: zAmountInput,
  currency: z.string(),
  // Required here, as the field is always there; the API's schema allows leaving it out.
  note: zIncomeCreate.shape.note.unwrap().unwrap(),
  ...zTagFields,
});

/** The fields shown only for some choices are checked only when they are shown. */
const resolver: Resolver<IncomeFormValues> = (values, context, options) =>
  zodResolver(
    incomeSchema.extend({
      newCategoryName:
        values.category === NEW_CATEGORY ? zIncomeCategoryCreate.shape.name : z.string(),
      paidAmount: values.currency === ACCOUNT_CURRENCY ? z.string() : zAmountInput,
    }),
    { error: describeIssue },
  )(values, context, options);

interface IncomeFormProps {
  income: IncomeResponse | undefined;
  onSaved: () => void;
}

function IncomeForm({ income, onSaved }: IncomeFormProps) {
  const queryClient = useQueryClient();
  const currencyCode = useCurrencyCode();
  const inOrder = useAccountOrder();
  const { data: allAccounts } = useSuspenseQuery(getBankAccountsOptions());
  // Hidden accounts are left out, unless the income is already in one.
  const accounts = inOrder(
    allAccounts.filter((account) => account.is_visible || account.id === income?.bank_account_id),
  );
  const { data: categories } = useSuspenseQuery({
    ...getIncomeCategoriesOptions(),
    select: categoryPaths,
  });
  const { data: currencies } = useSuspenseQuery({
    ...getCurrenciesOptions(),
    select: (data) => data.toSorted((a, b) => a.iso_code.localeCompare(b.iso_code)),
  });

  const accountCurrency = (accountId: string): number => {
    const found = allAccounts.find(({ id }) => id === Number(accountId));
    if (!found) {
      throw new Error(`Account ${accountId} is not one of the user's`);
    }
    return found.currency_id;
  };

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<IncomeFormValues>({
    resolver,
    defaultValues: income
      ? {
          account: String(income.bank_account_id),
          category: String(income.income_category_id),
          newCategoryName: '',
          date: dayOf(income.income_date),
          amount: income.amount_in_bank_account_currency,
          ...(income.transaction_currency_id === accountCurrency(String(income.bank_account_id))
            ? { currency: ACCOUNT_CURRENCY, paidAmount: '' }
            : {
                currency: String(income.transaction_currency_id),
                paidAmount: income.amount_in_transaction_currency,
              }),
          ...tagValues(income.tag_ids),
          note: income.note,
        }
      : {
          account: accounts[0] ? String(accounts[0].id) : '',
          category: categories[0] ? String(categories[0].id) : NEW_CATEGORY,
          newCategoryName: '',
          date: today(),
          amount: '',
          currency: ACCOUNT_CURRENCY,
          paidAmount: '',
          ...tagValues(),
          note: '',
        },
  });
  const [account, category, currency, chosenTags, newTags] = useWatch({
    control,
    name: ['account', 'category', 'currency', 'tags', 'newTags'],
  });
  const accountCode = currencyCode(accountCurrency(account));

  const save = useMutation({
    mutationFn: async (values: IncomeFormValues) => {
      let categoryId = Number(values.category);
      if (values.category === NEW_CATEGORY) {
        const { data: created } = await createIncomeCategory({
          body: { name: values.newCategoryName },
          throwOnError: true,
        });
        // The category stays even if the income then cannot be saved: choose it in the form, so
        // that trying again does not create another.
        await invalidate(queryClient, INCOME_CATEGORY_QUERIES);
        setValue('category', String(created.id));
        categoryId = created.id;
      }
      const amount = parseAmount(values.amount);
      const paidInOther = values.currency !== ACCOUNT_CURRENCY;
      const tagIds = await saveTags(queryClient, values, ({ tags, newTags }) => {
        setValue('tags', tags);
        setValue('newTags', newTags);
      });
      const body: IncomeCreate = {
        bank_account_id: Number(values.account),
        income_category_id: categoryId,
        transaction_currency_id: paidInOther
          ? Number(values.currency)
          : accountCurrency(values.account),
        amount_in_bank_account_currency: amount,
        amount_in_transaction_currency: paidInOther ? parseAmount(values.paidAmount) : amount,
        // On the same day, the time stays as it was, and with it the order of the day's incomes.
        income_date:
          income && values.date === dayOf(income.income_date)
            ? income.income_date
            : startOf(values.date),
        note: values.note,
        tag_ids: tagIds,
      };
      const { data } = income
        ? await updateIncome({ path: { income_id: income.id }, body, throwOnError: true })
        : await createIncome({ body, throwOnError: true });
      return data;
    },
    // The list shows the change by the time the dialog closes.
    onSuccess: async () => {
      await invalidate(queryClient, INCOME_QUERIES);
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
      <FormField label="Account" error={errors.account?.message}>
        {(controlProps) => (
          <Controller
            control={control}
            name="account"
            render={({ field }) => (
              <NativeSelect
                {...controlProps}
                {...field}
                onChange={(event) => {
                  field.onChange(event);
                  // A currency the user chose that is the new account's own is that account's.
                  if (getValues('currency') === String(accountCurrency(event.target.value))) {
                    setValue('currency', ACCOUNT_CURRENCY);
                  }
                }}
              >
                <AccountOptions accounts={accounts} />
              </NativeSelect>
            )}
          />
        )}
      </FormField>

      {/* With no category yet there is nothing to choose: the income starts the first one. */}
      {categories.length > 0 && (
        <FormField label="Category" error={errors.category?.message}>
          {(controlProps) => (
            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <NativeSelect {...controlProps} {...field}>
                  {categories.map(({ id, path }) => (
                    <NativeSelectOption key={id} value={String(id)}>
                      {path}
                    </NativeSelectOption>
                  ))}
                  <NativeSelectOption value={NEW_CATEGORY}>New category…</NativeSelectOption>
                </NativeSelect>
              )}
            />
          )}
        </FormField>
      )}
      {category === NEW_CATEGORY && (
        <FormField
          label={categories.length > 0 ? 'New category' : 'Category'}
          hint="Such as Salary, Gifts or Interest."
          error={errors.newCategoryName?.message}
        >
          {(controlProps) => <Input {...controlProps} {...register('newCategoryName')} />}
        </FormField>
      )}

      <FormField label="Date" error={errors.date?.message}>
        {(controlProps) => <Input type="date" {...controlProps} {...register('date')} />}
      </FormField>

      <FormField
        label={`Amount in ${accountCode}`}
        hint="What the account was credited."
        error={errors.amount?.message}
      >
        {(controlProps) => (
          <Input inputMode="decimal" autoComplete="off" {...controlProps} {...register('amount')} />
        )}
      </FormField>

      <FormField
        label="Paid in"
        hint="The currency the payer paid in, if it was not the account's."
        error={errors.currency?.message}
      >
        {(controlProps) => (
          <Controller
            control={control}
            name="currency"
            render={({ field }) => (
              <NativeSelect {...controlProps} {...field}>
                <NativeSelectOption value={ACCOUNT_CURRENCY}>
                  {accountCode} – the account&apos;s currency
                </NativeSelectOption>
                {currencies
                  .filter(({ id }) => id !== accountCurrency(account))
                  .map(({ id, iso_code, name }) => (
                    <NativeSelectOption key={id} value={String(id)}>
                      {iso_code} – {name}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            )}
          />
        )}
      </FormField>
      {currency !== ACCOUNT_CURRENCY && (
        <FormField
          label={`Amount in ${currencyCode(Number(currency))}`}
          hint="What the payer paid."
          error={errors.paidAmount?.message}
        >
          {(controlProps) => (
            <Input
              inputMode="decimal"
              autoComplete="off"
              {...controlProps}
              {...register('paidAmount')}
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
          {income ? 'Save' : 'Add income'}
        </Button>
      </DialogFooter>
    </form>
  );
}
