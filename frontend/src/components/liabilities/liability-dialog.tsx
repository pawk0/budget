import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Controller, type Resolver, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import {
  getBankAccountsOptions,
  getLiabilitiesOptions,
  getLiabilityCategoriesOptions,
  getProductsOptions,
} from '@/api/@tanstack/react-query.gen';
import { createLiability, createLiabilityCategory, updateLiability } from '@/api/sdk.gen';
import type { LiabilityCreate, LiabilityResponse } from '@/api/types.gen';
import { zLiabilityCategoryCreate, zLiabilityCreate } from '@/api/zod.gen';
import { AccountOptions } from '@/components/accounts/account-options';
import { ProductPicker } from '@/components/expenses/pickers';
import { FormField } from '@/components/form-field';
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
import { useCurrencyCode } from '@/lib/currencies';
import { dayOf, startOf, today } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import { productLabel } from '@/lib/products';
import { invalidate, LIABILITY_CATEGORY_QUERIES, LIABILITY_QUERIES } from '@/lib/queries';
import { byName } from '@/lib/sort';
import { describeIssue, zAmountInput, zDayInput } from '@/lib/validation';

interface LiabilityDialogProps {
  /** The liability to edit; without one, the dialog adds a liability. */
  liability?: LiabilityResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Adds or edits the terms of a loan or an instalment purchase, tracked by one loan account. */
export function LiabilityDialog({ liability, trigger }: LiabilityDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{liability ? 'Edit liability' : 'New liability'}</DialogTitle>
          <DialogDescription>
            The terms of a loan or an instalment purchase. What you borrow and repay is recorded on
            its loan account.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <LiabilityForm
          liability={liability}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The category select's value for a category to create with the liability. */
const NEW_CATEGORY = 'new';

/** The form's fields. Selects hold ids as strings, as select elements do. */
interface LiabilityFormValues {
  account: string;
  /** A category's id, or NEW_CATEGORY. */
  category: string;
  newCategoryName: string;
  /** The chosen product's id, or "" for none, or while what is typed matches none. */
  productId: string;
  /** The chosen product's label, or the text typed. */
  product: string;
  /** In the currency of the loan account. */
  principal: string;
  startDate: string;
  /** Both optional: "" for terms not agreed in instalments. */
  installmentCount: string;
  installmentAmount: string;
  note: string;
}

/** A whole number of instalments above zero, or "" for none. */
const zInstallmentCount = z
  .string()
  .trim()
  .refine((text) => text === '' || /^\d+$/.test(text), { error: 'Enter a whole number' })
  .refine((text) => text === '' || Number(text) > 0, { error: 'Must be more than zero' })
  .refine((text) => text.length <= 6, { error: 'Too large' });

const liabilitySchema = z
  .object({
    account: z.string().min(1, { error: 'Choose a loan account' }),
    category: z.string(),
    newCategoryName: z.string(),
    productId: z.string(),
    product: z.string(),
    principal: zAmountInput,
    startDate: zDayInput,
    installmentCount: zInstallmentCount,
    installmentAmount: z.string(),
    // Required here, as the field is always there; the API's schema allows leaving it out.
    note: zLiabilityCreate.shape.note.unwrap().unwrap(),
  })
  .refine(({ productId, product }) => productId !== '' || product.trim() === '', {
    path: ['product'],
    error: 'Choose one of your products, or leave this empty',
  });

/** The amount of an instalment is checked only when one is given. */
const resolver: Resolver<LiabilityFormValues> = (values, context, options) =>
  zodResolver(
    liabilitySchema.safeExtend({
      installmentAmount: values.installmentAmount.trim() === '' ? z.string() : zAmountInput,
      newCategoryName:
        values.category === NEW_CATEGORY ? zLiabilityCategoryCreate.shape.name : z.string(),
    }),
    { error: describeIssue },
  )(values, context, options);

interface LiabilityFormProps {
  liability: LiabilityResponse | undefined;
  onSaved: () => void;
}

function LiabilityForm({ liability, onSaved }: LiabilityFormProps) {
  const queryClient = useQueryClient();
  const currencyCode = useCurrencyCode();
  const inOrder = useAccountOrder();
  const { data: allAccounts } = useSuspenseQuery(getBankAccountsOptions());
  const { data: liabilities } = useSuspenseQuery(getLiabilitiesOptions());
  const { data: categories } = useSuspenseQuery({
    ...getLiabilityCategoriesOptions(),
    select: (data) => data.toSorted(byName),
  });
  const { data: products } = useSuspenseQuery(getProductsOptions());
  // A loan account tracks one liability: those of the others are left out, and so are hidden ones,
  // unless this liability's own account is one.
  const taken = new Set(
    liabilities.filter(({ id }) => id !== liability?.id).map((each) => each.bank_account_id),
  );
  const accounts = inOrder(
    allAccounts.filter(
      ({ id, kind, is_visible }) =>
        kind === 'loan' && !taken.has(id) && (is_visible || id === liability?.bank_account_id),
    ),
  );
  const product = products.find(({ id }) => id === liability?.product_id);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LiabilityFormValues>({
    resolver,
    defaultValues: liability
      ? {
          account: String(liability.bank_account_id),
          category: String(liability.liability_category_id),
          newCategoryName: '',
          productId: product ? String(product.id) : '',
          product: product ? productLabel(product) : '',
          principal: liability.principal_amount,
          startDate: dayOf(liability.start_date),
          installmentCount:
            liability.installment_count === null ? '' : String(liability.installment_count),
          installmentAmount: liability.installment_amount ?? '',
          note: liability.note,
        }
      : {
          account: accounts[0] ? String(accounts[0].id) : '',
          category: categories[0] ? String(categories[0].id) : NEW_CATEGORY,
          newCategoryName: '',
          productId: '',
          product: '',
          principal: '',
          startDate: today(),
          installmentCount: '',
          installmentAmount: '',
          note: '',
        },
  });
  const [account, category] = useWatch({ control, name: ['account', 'category'] });
  const accountCurrency = allAccounts.find(({ id }) => id === Number(account))?.currency_id;
  const inCurrency = accountCurrency === undefined ? '' : ` in ${currencyCode(accountCurrency)}`;

  const save = useMutation({
    mutationFn: async (values: LiabilityFormValues) => {
      let categoryId = Number(values.category);
      if (values.category === NEW_CATEGORY) {
        const { data: created } = await createLiabilityCategory({
          body: { name: values.newCategoryName },
          throwOnError: true,
        });
        // The category stays even if the liability then cannot be saved: choose it in the form,
        // so that trying again does not create another.
        await invalidate(queryClient, LIABILITY_CATEGORY_QUERIES);
        setValue('category', String(created.id));
        categoryId = created.id;
      }
      const count = values.installmentCount.trim();
      const body: LiabilityCreate = {
        bank_account_id: Number(values.account),
        liability_category_id: categoryId,
        product_id: values.productId === '' ? null : Number(values.productId),
        principal_amount: parseAmount(values.principal),
        // On the same day, the time stays as it was.
        start_date:
          liability && values.startDate === dayOf(liability.start_date)
            ? liability.start_date
            : startOf(values.startDate),
        installment_count: count === '' ? null : Number(count),
        installment_amount:
          values.installmentAmount.trim() === '' ? null : parseAmount(values.installmentAmount),
        note: values.note,
      };
      const { data } = liability
        ? await updateLiability({ path: { liability_id: liability.id }, body, throwOnError: true })
        : await createLiability({ body, throwOnError: true });
      return data;
    },
    // The list shows the change by the time the dialog closes.
    onSuccess: async () => {
      await invalidate(queryClient, LIABILITY_QUERIES);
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
      <FormField
        label="Loan account"
        hint="The account the loan's payouts, purchases and repayments are recorded on."
        error={errors.account?.message}
      >
        {(controlProps) => (
          <Controller
            control={control}
            name="account"
            render={({ field }) => (
              <NativeSelect {...controlProps} {...field}>
                <AccountOptions accounts={accounts} />
              </NativeSelect>
            )}
          />
        )}
      </FormField>

      {/* With no category yet there is nothing to choose: the liability starts the first one. */}
      {categories.length > 0 && (
        <FormField label="Category" error={errors.category?.message}>
          {(controlProps) => (
            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <NativeSelect {...controlProps} {...field}>
                  {categories.map(({ id, name }) => (
                    <NativeSelectOption key={id} value={String(id)}>
                      {name}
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
          hint="Such as Mortgage, Car loan or Hire purchase."
          error={errors.newCategoryName?.message}
        >
          {(controlProps) => <Input {...controlProps} {...register('newCategoryName')} />}
        </FormField>
      )}

      <FormField
        label={`Amount borrowed${inCurrency}`}
        hint="Borrowed or financed, without interest and fees."
        error={errors.principal?.message}
      >
        {(controlProps) => (
          <Input
            inputMode="decimal"
            autoComplete="off"
            {...controlProps}
            {...register('principal')}
          />
        )}
      </FormField>

      <FormField label="Start date" error={errors.startDate?.message}>
        {(controlProps) => <Input type="date" {...controlProps} {...register('startDate')} />}
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Instalments" hint="Optional." error={errors.installmentCount?.message}>
          {(controlProps) => (
            <Input
              inputMode="numeric"
              autoComplete="off"
              {...controlProps}
              {...register('installmentCount')}
            />
          )}
        </FormField>
        <FormField
          label={`Instalment${inCurrency}`}
          hint="Optional."
          error={errors.installmentAmount?.message}
        >
          {(controlProps) => (
            <Input
              inputMode="decimal"
              autoComplete="off"
              {...controlProps}
              {...register('installmentAmount')}
            />
          )}
        </FormField>
      </div>

      <FormField
        label="Product"
        hint="Optional: what was bought with it, for an instalment purchase."
        error={errors.product?.message}
      >
        {(controlProps) => (
          <Controller
            control={control}
            name="product"
            render={({ field }) => (
              <ProductPicker
                existingOnly
                control={controlProps}
                value={field.value}
                ref={field.ref}
                onBlur={field.onBlur}
                onType={(text) => {
                  setValue('productId', '');
                  field.onChange(text);
                }}
                onChoose={({ id, label }) => {
                  setValue('productId', String(id));
                  field.onChange(label);
                }}
              />
            )}
          />
        )}
      </FormField>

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
          {liability ? 'Save' : 'Add liability'}
        </Button>
      </DialogFooter>
    </form>
  );
}
