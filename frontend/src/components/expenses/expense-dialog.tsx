import { zodResolver } from '@hookform/resolvers/zod';
import {
  useMutation,
  useQueryClient,
  useSuspenseQueries,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { type ReactNode, Suspense, useEffect, useId, useState } from 'react';
import {
  type Control,
  Controller,
  type FieldErrors,
  type Resolver,
  useFieldArray,
  useForm,
  useWatch,
} from 'react-hook-form';
import { z } from 'zod';

import {
  getBankAccountsOptions,
  getCurrenciesOptions,
  getMeOptions,
  getProductCategoriesOptions,
  getProductOptions,
  getShopsOptions,
  getTagsOptions,
} from '@/api/@tanstack/react-query.gen';
import {
  createExpense,
  createProduct,
  createProductCategory,
  createShop,
  createTag,
  getShops,
  updateExpense,
} from '@/api/sdk.gen';
import type { ExpenseCreate, ExpenseItemCreate, ExpenseResponse } from '@/api/types.gen';
import { zExpenseCreate, zProductCategoryCreate, zProductCreate, zShopCreate } from '@/api/zod.gen';
import { AccountOptions } from '@/components/accounts/account-options';
import { ProductPicker, ShopPicker } from '@/components/expenses/pickers';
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
import { Textarea } from '@/components/ui/textarea';
import { useAccountOrder } from '@/lib/accounts';
import { errorMessage } from '@/lib/api';
import { categoryPaths } from '@/lib/categories';
import { useCurrencyCode } from '@/lib/currencies';
import { dayOf, startOf, today } from '@/lib/dates';
import {
  amountIssue,
  formatMoney,
  isNegative,
  lineTotal,
  parseAmount,
  parseQuantity,
  plainNumber,
  quantityIssue,
  sameMoney,
  subtractMoney,
  sumMoney,
} from '@/lib/money';
import { productLabel, sameName } from '@/lib/products';
import {
  EXPENSE_QUERIES,
  invalidate,
  PRODUCT_CATEGORY_QUERIES,
  PRODUCT_QUERIES,
  SHOP_QUERIES,
  TAG_QUERIES,
} from '@/lib/queries';
import { describeIssue, zAmountInput, zDayInput, zQuantityInput } from '@/lib/validation';

interface ExpenseDialogProps {
  /** The expense to edit; without one, the dialog records a new expense. */
  expense?: ExpenseResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/**
 * Records or edits an expense: where it was spent, what was bought and what paid for it. A shop, a
 * product, a product's category or a tag the user names that does not exist yet is created first.
 */
export function ExpenseDialog({ expense, trigger }: ExpenseDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{expense ? 'Edit expense' : 'New expense'}</DialogTitle>
          <DialogDescription>
            A purchase: the shop, the items on the receipt and the accounts that paid.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh.
            An expense's products are fetched when it is edited. */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <ExpenseForm
            expense={expense}
            onSaved={() => {
              setOpen(false);
            }}
          />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}

/** The category select's value for a category to create with the product. */
const NEW_CATEGORY = 'new';

/** An item of the expense. Selects hold ids as strings, as select elements do. */
interface ItemValues {
  /** The product's id, or '' for a new product named `product`. */
  productId: string;
  /** The product's label, or the name typed for a new one. */
  product: string;
  quantity: string;
  /** In the expense's currency. */
  unitPrice: string;
  /** For a new product: its category's id, or NEW_CATEGORY. */
  category: string;
  newCategoryName: string;
  /** For a new product: the size of its package, in `unit`s. */
  size: string;
  unit: string;
}

/** A part of the price paid from one account. */
interface PaymentValues {
  account: string;
  /** In the expense's currency. */
  amount: string;
  /** In the account's currency, when that is another. */
  accountAmount: string;
}

interface ExpenseFormValues {
  /** The shop's id, or '' for a new shop named `shop`. */
  shopId: string;
  shop: string;
  currency: string;
  date: string;
  items: ItemValues[];
  payments: PaymentValues[];
  /** The ids of the tags chosen. */
  tags: string[];
  /** Tags to create, by name. */
  newTags: string[];
  note: string;
}

interface ExpenseFormProps {
  expense: ExpenseResponse | undefined;
  onSaved: () => void;
}

function ExpenseForm({ expense, onSaved }: ExpenseFormProps) {
  const queryClient = useQueryClient();
  const currencyCode = useCurrencyCode();
  const inOrder = useAccountOrder();
  const { data: me } = useSuspenseQuery(getMeOptions());
  const { data: allAccounts } = useSuspenseQuery(getBankAccountsOptions());
  const paidFrom = new Set(expense?.payment_splits.map((split) => split.bank_account_id));
  // Hidden accounts are left out, unless the expense was already paid from one.
  const accounts = inOrder(
    allAccounts.filter((account) => account.is_visible || paidFrom.has(account.id)),
  );
  const { data: currencies } = useSuspenseQuery({
    ...getCurrenciesOptions(),
    select: (data) => data.toSorted((a, b) => a.iso_code.localeCompare(b.iso_code)),
  });
  const { data: categories } = useSuspenseQuery({
    ...getProductCategoriesOptions(),
    select: categoryPaths,
  });
  const { data: shops } = useSuspenseQuery(getShopsOptions());
  const { data: tags } = useSuspenseQuery(getTagsOptions());
  // The labels of the expense's products, to show its items.
  const products = useSuspenseQueries({
    queries: (expense?.items ?? []).map((item) =>
      getProductOptions({ path: { product_id: item.product_id } }),
    ),
  }).map(({ data }) => data);

  const accountCurrency = (accountId: string): number | undefined =>
    allAccounts.find(({ id }) => id === Number(accountId))?.currency_id;

  const newItem = (): ItemValues => ({
    productId: '',
    product: '',
    quantity: '1',
    unitPrice: '',
    category: categories[0] ? String(categories[0].id) : NEW_CATEGORY,
    newCategoryName: '',
    size: '1',
    unit: 'pcs',
  });

  /**
   * The checks of each item and payment depend on what it holds. The values are submitted as they
   * are (`raw`), ids and all, rather than as the schema's output.
   */
  const resolver: Resolver<ExpenseFormValues> = (values, context, options) =>
    zodResolver(
      schemaFor(values, accountCurrency) as unknown as z.ZodType<
        ExpenseFormValues,
        ExpenseFormValues
      >,
      { error: describeIssue },
      { raw: true },
    )(values, context, options);

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<ExpenseFormValues>({
    resolver,
    defaultValues: expense
      ? {
          shopId: String(expense.shop_id),
          shop: shops.find(({ id }) => id === expense.shop_id)?.name ?? '',
          currency: String(expense.transaction_currency_id),
          date: dayOf(expense.expense_date),
          items: expense.items.map((item, index) => ({
            ...newItem(),
            productId: String(item.product_id),
            product: products[index] ? productLabel(products[index]) : '',
            quantity: plainNumber(item.quantity),
            unitPrice: item.unit_price,
          })),
          payments: expense.payment_splits.map((split) => ({
            account: String(split.bank_account_id),
            amount: split.amount_in_transaction_currency,
            accountAmount: split.amount_in_bank_account_currency,
          })),
          tags: expense.tag_ids.map(String),
          newTags: [],
          note: expense.note,
        }
      : {
          shopId: '',
          shop: '',
          currency: String(me.base_currency_id),
          date: today(),
          items: [newItem()],
          payments: [
            { account: accounts[0] ? String(accounts[0].id) : '', amount: '', accountAmount: '' },
          ],
          tags: [],
          newTags: [],
          note: '',
        },
  });
  const itemRows = useFieldArray({ control, name: 'items' });
  const paymentRows = useFieldArray({ control, name: 'payments' });
  const [shopId, shop, currency, items, payments, chosenTags, newTags] = useWatch({
    control,
    name: ['shopId', 'shop', 'currency', 'items', 'payments', 'tags', 'newTags'],
  });
  const code = currencyCode(Number(currency));
  const formId = useId();

  const itemsTotal = sumOf(items.map(({ quantity, unitPrice }) => itemTotal(quantity, unitPrice)));
  const paid = sumOf(payments.map(({ amount }) => validAmount(amount)));

  // While one account pays it all, it pays what the items come to, until the user types an amount
  // (an expense being edited, unless it was so already).
  const [amountTyped, setAmountTyped] = useState(() => {
    const [only, ...others] = expense?.payment_splits ?? [];
    return (
      expense !== undefined &&
      !(
        only !== undefined &&
        others.length === 0 &&
        sameMoney(only.amount_in_transaction_currency, expense.items_total)
      )
    );
  });
  const onePayment = payments.length === 1;
  useEffect(() => {
    if (onePayment && !amountTyped && itemsTotal !== undefined) {
      setValue('payments.0.amount', itemsTotal);
    }
  }, [onePayment, amountTyped, itemsTotal, setValue]);

  const save = useMutation({
    mutationFn: async (values: ExpenseFormValues) => {
      // Each thing created stays even if the expense then cannot be saved: it is chosen in the
      // form, so that trying again does not create it twice.
      let shopIdToSave = Number(values.shopId);
      if (values.shopId === '') {
        shopIdToSave = await findOrCreateShop(values.shop.trim());
        await invalidate(queryClient, SHOP_QUERIES);
        setValue('shopId', String(shopIdToSave));
      }

      const createdCategories = new Map<string, number>();
      const items: ExpenseItemCreate[] = [];
      for (const [index, item] of values.items.entries()) {
        let productId = Number(item.productId);
        if (item.productId === '') {
          let categoryId = Number(item.category);
          if (item.category === NEW_CATEGORY) {
            // Products named in one expense can start one category together.
            const name = item.newCategoryName.trim();
            const key = name.toLocaleLowerCase();
            categoryId =
              createdCategories.get(key) ??
              (await createProductCategory({ body: { name }, throwOnError: true })).data.id;
            createdCategories.set(key, categoryId);
            await invalidate(queryClient, PRODUCT_CATEGORY_QUERIES);
            setValue(`items.${index}.category`, String(categoryId));
          }
          const { data: product } = await createProduct({
            body: {
              name: item.product.trim(),
              barcode: null,
              product_category_id: categoryId,
              package_size: parseQuantity(item.size),
              unit: item.unit.trim(),
            },
            throwOnError: true,
          });
          await invalidate(queryClient, PRODUCT_QUERIES);
          setValue(`items.${index}.productId`, String(product.id));
          setValue(`items.${index}.product`, productLabel(product));
          productId = product.id;
        }
        items.push({
          product_id: productId,
          quantity: parseQuantity(item.quantity),
          unit_price: parseAmount(item.unitPrice),
        });
      }

      const tagIds = values.tags.map(Number);
      for (const name of values.newTags) {
        const { data: tag } = await createTag({ body: { name }, throwOnError: true });
        await invalidate(queryClient, TAG_QUERIES);
        tagIds.push(tag.id);
        setValue('tags', tagIds.map(String));
        setValue(
          'newTags',
          getValues('newTags').filter((each) => each !== name),
        );
      }

      const currencyId = Number(values.currency);
      const body: ExpenseCreate = {
        shop_id: shopIdToSave,
        transaction_currency_id: currencyId,
        // On the same day, the time stays as it was, and with it the order of the day's expenses.
        expense_date:
          expense && values.date === dayOf(expense.expense_date)
            ? expense.expense_date
            : startOf(values.date),
        note: values.note,
        tag_ids: tagIds,
        items,
        payment_splits: values.payments.map((payment) => {
          const amount = parseAmount(payment.amount);
          return {
            bank_account_id: Number(payment.account),
            amount_in_transaction_currency: amount,
            amount_in_bank_account_currency:
              accountCurrency(payment.account) === currencyId
                ? amount
                : parseAmount(payment.accountAmount),
          };
        }),
      };
      const { data } = expense
        ? await updateExpense({ path: { expense_id: expense.id }, body, throwOnError: true })
        : await createExpense({ body, throwOnError: true });
      return data;
    },
    // The list shows the change by the time the dialog closes.
    onSuccess: async () => {
      await invalidate(queryClient, EXPENSE_QUERIES);
      onSaved();
    },
  });

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(event) => {
        void handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-start">
        <FormField
          label="Shop"
          hint={
            shopId === '' && shop.trim() !== ''
              ? 'A new shop, added with the expense.'
              : 'Type to find one of your shops, or to name a new one.'
          }
          error={errors.shop?.message}
        >
          {(controlProps) => (
            <Controller
              control={control}
              name="shop"
              render={({ field }) => (
                <ShopPicker
                  control={controlProps}
                  value={field.value}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  onType={(text) => {
                    field.onChange(text);
                    setValue('shopId', '');
                  }}
                  onChoose={({ id, label }) => {
                    field.onChange(label);
                    setValue('shopId', String(id));
                  }}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Date" error={errors.date?.message}>
          {(controlProps) => <Input type="date" {...controlProps} {...register('date')} />}
        </FormField>
        <FormField label="Currency" error={errors.currency?.message}>
          {(controlProps) => (
            <NativeSelect {...controlProps} {...register('currency')}>
              {currencies.map(({ id, iso_code, name }) => (
                <NativeSelectOption key={id} value={String(id)}>
                  {iso_code} – {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
      </div>

      <section aria-labelledby={`${formId}-items`} className="grid gap-3">
        <SectionHeading id={`${formId}-items`}>Items</SectionHeading>
        {itemRows.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No items: the expense is only what was paid.
          </p>
        )}
        {itemRows.fields.map((row, index) => (
          <ItemRow
            key={row.id}
            index={index}
            control={control}
            errors={errors}
            currencyCode={code}
            categories={categories}
            onRemove={() => {
              itemRows.remove(index);
            }}
            setProduct={(productId, product) => {
              setValue(`items.${index}.productId`, productId);
              setValue(`items.${index}.product`, product);
            }}
          />
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              itemRows.append(newItem());
            }}
          >
            <PlusIcon /> Add item
          </Button>
        </div>
      </section>

      <section aria-labelledby={`${formId}-payments`} className="grid gap-3">
        <SectionHeading id={`${formId}-payments`}>Paid from</SectionHeading>
        {paymentRows.fields.map((row, index) => (
          <PaymentRow
            key={row.id}
            index={index}
            control={control}
            errors={errors}
            expenseCurrency={code}
            accountCode={(accountId) => {
              const currencyId = accountCurrency(accountId);
              return currencyId === undefined || currencyId === Number(currency)
                ? undefined
                : currencyCode(currencyId);
            }}
            accounts={<AccountOptions accounts={accounts} />}
            onAmountTyped={() => {
              setAmountTyped(true);
            }}
            onRemove={
              paymentRows.fields.length > 1
                ? () => {
                    paymentRows.remove(index);
                  }
                : undefined
            }
          />
        ))}
        {paymentRows.fields.length < accounts.length && (
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const used = new Set(getValues('payments').map(({ account }) => account));
                const next = accounts.find(({ id }) => !used.has(String(id)));
                paymentRows.append({
                  account: next ? String(next.id) : '',
                  amount: '',
                  accountAmount: '',
                });
              }}
            >
              <PlusIcon /> Add account
            </Button>
          </div>
        )}
        <Totals itemsTotal={itemsTotal} paid={paid} currencyCode={code} />
      </section>

      <TagsField
        tags={tags}
        chosen={chosenTags}
        newTags={newTags}
        onChange={(chosen, created) => {
          setValue('tags', chosen);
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
          {expense ? 'Save' : 'Add expense'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function SectionHeading({ id, children }: { id: string; children: string }) {
  return (
    <h3 id={id} className="text-sm font-semibold">
      {children}
    </h3>
  );
}

/** The shop named `name`, in any case, if the user has one (names of shops are unique), or a new one. */
async function findOrCreateShop(name: string): Promise<number> {
  const { data: found } = await getShops({ query: { q: name }, throwOnError: true });
  const existing = found.find((each) => sameName(each.name, name));
  if (existing) {
    return existing.id;
  }
  const { data: created } = await createShop({ body: { name }, throwOnError: true });
  return created.id;
}

/** What an item costs, or undefined while its quantity or price is not a valid number. */
function itemTotal(quantity: string, unitPrice: string): string | undefined {
  return quantityIssue(quantity) === undefined && amountIssue(unitPrice) === undefined
    ? lineTotal(parseQuantity(quantity), parseAmount(unitPrice))
    : undefined;
}

function validAmount(text: string): string | undefined {
  return amountIssue(text) === undefined ? parseAmount(text) : undefined;
}

/** The sum of the amounts given so far with two decimal places, or undefined if none is. */
function sumOf(amounts: readonly (string | undefined)[]): string | undefined {
  const given = amounts.filter((amount) => amount !== undefined);
  return given.length === 0 ? undefined : parseAmount(sumMoney(given));
}

/** A list checked by one schema for each of its rows, which differ by what each row holds. */
function tupleOf(rows: z.ZodType[]) {
  const [first, ...rest] = rows;
  return first ? z.tuple([first, ...rest]) : z.tuple([]);
}

/** A field required only for some choices. */
const optional = z.string();

/** The checks of the form, for what it holds now: the fields shown only for some choices are checked when shown. */
function schemaFor(
  values: ExpenseFormValues,
  accountCurrency: (accountId: string) => number | undefined,
) {
  const newProduct = (item: ItemValues) => item.productId === '';
  return z.object({
    shop: values.shopId === '' ? zShopCreate.shape.name : optional,
    currency: z.string().min(1),
    date: zDayInput,
    items: tupleOf(
      values.items.map((item, index) =>
        z.object({
          product: newProduct(item)
            ? zProductCreate.shape.name
            : optional.refine(
                () =>
                  !values.items
                    .slice(0, index)
                    .some(({ productId }) => productId === item.productId),
                'Already in another item: change its quantity there',
              ),
          quantity: zQuantityInput,
          unitPrice: zAmountInput,
          category: newProduct(item) ? z.string().min(1) : optional,
          newCategoryName:
            newProduct(item) && item.category === NEW_CATEGORY
              ? zProductCategoryCreate.shape.name
              : optional,
          size: newProduct(item) ? zQuantityInput : optional,
          unit: newProduct(item) ? z.string().trim().min(1).max(10) : optional,
        }),
      ),
    ),
    payments: tupleOf(
      values.payments.map((payment, index) =>
        z.object({
          account: z
            .string()
            .min(1)
            .refine(
              () =>
                !values.payments.slice(0, index).some(({ account }) => account === payment.account),
              'This account already pays a part',
            ),
          amount: zAmountInput,
          accountAmount:
            accountCurrency(payment.account) === Number(values.currency) ? optional : zAmountInput,
        }),
      ),
    ),
    // Required here, as the field is always there; the API's schema allows leaving it out.
    note: zExpenseCreate.shape.note.unwrap().unwrap(),
  });
}

interface ItemRowProps {
  index: number;
  control: Control<ExpenseFormValues>;
  errors: FieldErrors<ExpenseFormValues>;
  currencyCode: string;
  categories: readonly { id: number; path: string }[];
  onRemove: () => void;
  setProduct: (productId: string, product: string) => void;
}

/** An item: the product, how many and at what price; for a new product, also what it is. */
function ItemRow({
  index,
  control,
  errors,
  currencyCode,
  categories,
  onRemove,
  setProduct,
}: ItemRowProps) {
  const [productId, product, quantity, unitPrice, category] = useWatch({
    control,
    name: [
      `items.${index}.productId`,
      `items.${index}.product`,
      `items.${index}.quantity`,
      `items.${index}.unitPrice`,
      `items.${index}.category`,
    ],
  });
  const rowErrors = errors.items?.[index];
  const total = itemTotal(quantity, unitPrice);
  const isNew = productId === '' && product.trim() !== '';
  const number = String(index + 1);

  return (
    <fieldset className="grid gap-3 rounded-md border p-3">
      <legend className="sr-only">Item {number}</legend>
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem_8rem_6rem] sm:items-start">
        <FormField
          label="Product"
          hint={isNew ? 'A new product, added with the expense.' : undefined}
          error={rowErrors?.product?.message}
        >
          {(controlProps) => (
            <Controller
              control={control}
              name={`items.${index}.product`}
              render={({ field }) => (
                <ProductPicker
                  control={controlProps}
                  value={field.value}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  onType={(text) => {
                    setProduct('', text);
                  }}
                  onChoose={({ id, label }) => {
                    setProduct(String(id), label);
                  }}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Quantity" error={rowErrors?.quantity?.message}>
          {(controlProps) => (
            <Controller
              control={control}
              name={`items.${index}.quantity`}
              render={({ field }) => (
                <Input inputMode="decimal" autoComplete="off" {...controlProps} {...field} />
              )}
            />
          )}
        </FormField>
        <FormField label={`Unit price in ${currencyCode}`} error={rowErrors?.unitPrice?.message}>
          {(controlProps) => (
            <Controller
              control={control}
              name={`items.${index}.unitPrice`}
              render={({ field }) => (
                <Input inputMode="decimal" autoComplete="off" {...controlProps} {...field} />
              )}
            />
          )}
        </FormField>
        <div className="flex items-end justify-between gap-2 sm:h-full sm:flex-col sm:items-end">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove item ${number}`}
            onClick={onRemove}
          >
            <Trash2Icon />
          </Button>
          <output
            aria-label={`Total of item ${number}`}
            className="pb-2 text-sm whitespace-nowrap tabular-nums"
          >
            {total === undefined ? '–' : formatMoney(total, currencyCode)}
          </output>
        </div>
      </div>

      {isNew && (
        <div className="grid gap-3 sm:grid-cols-[1fr_6rem_8rem_6rem] sm:items-start">
          <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
            {categories.length > 0 && (
              <FormField label="Category" error={rowErrors?.category?.message}>
                {(controlProps) => (
                  <Controller
                    control={control}
                    name={`items.${index}.category`}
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
                hint={categories.length > 0 ? undefined : 'Such as Food, Household or Clothes.'}
                error={rowErrors?.newCategoryName?.message}
              >
                {(controlProps) => (
                  <Controller
                    control={control}
                    name={`items.${index}.newCategoryName`}
                    render={({ field }) => <Input {...controlProps} {...field} />}
                  />
                )}
              </FormField>
            )}
          </div>
          <FormField label="Package size" error={rowErrors?.size?.message}>
            {(controlProps) => (
              <Controller
                control={control}
                name={`items.${index}.size`}
                render={({ field }) => (
                  <Input inputMode="decimal" autoComplete="off" {...controlProps} {...field} />
                )}
              />
            )}
          </FormField>
          <FormField label="Unit" error={rowErrors?.unit?.message}>
            {(controlProps) => (
              <Controller
                control={control}
                name={`items.${index}.unit`}
                render={({ field }) => <Input maxLength={10} {...controlProps} {...field} />}
              />
            )}
          </FormField>
        </div>
      )}
    </fieldset>
  );
}

interface PaymentRowProps {
  index: number;
  control: Control<ExpenseFormValues>;
  errors: FieldErrors<ExpenseFormValues>;
  expenseCurrency: string;
  /** The code of an account's currency when it is not the expense's. */
  accountCode: (accountId: string) => string | undefined;
  accounts: ReactNode;
  onAmountTyped: () => void;
  /** Absent for the only payment: something has to pay. */
  onRemove: (() => void) | undefined;
}

/** A part of the price, paid from one account; in the account's currency too, if it has another. */
function PaymentRow({
  index,
  control,
  errors,
  expenseCurrency,
  accountCode,
  accounts,
  onAmountTyped,
  onRemove,
}: PaymentRowProps) {
  const account = useWatch({ control, name: `payments.${index}.account` });
  const rowErrors = errors.payments?.[index];
  const otherCode = accountCode(account);
  const number = String(index + 1);

  return (
    <fieldset className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-start">
      <legend className="sr-only">Payment {number}</legend>
      <FormField label="Account" error={rowErrors?.account?.message}>
        {(controlProps) => (
          <Controller
            control={control}
            name={`payments.${index}.account`}
            render={({ field }) => (
              <NativeSelect {...controlProps} {...field}>
                {accounts}
              </NativeSelect>
            )}
          />
        )}
      </FormField>
      <FormField label={`Amount in ${expenseCurrency}`} error={rowErrors?.amount?.message}>
        {(controlProps) => (
          <Controller
            control={control}
            name={`payments.${index}.amount`}
            render={({ field }) => (
              <Input
                inputMode="decimal"
                autoComplete="off"
                {...controlProps}
                {...field}
                onChange={(event) => {
                  field.onChange(event);
                  onAmountTyped();
                }}
              />
            )}
          />
        )}
      </FormField>
      {otherCode === undefined ? (
        <div className="hidden sm:block" />
      ) : (
        <FormField label={`Charged in ${otherCode}`} error={rowErrors?.accountAmount?.message}>
          {(controlProps) => (
            <Controller
              control={control}
              name={`payments.${index}.accountAmount`}
              render={({ field }) => (
                <Input inputMode="decimal" autoComplete="off" {...controlProps} {...field} />
              )}
            />
          )}
        </FormField>
      )}
      <div className="flex justify-end sm:pt-6">
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove payment ${number}`}
            onClick={onRemove}
          >
            <Trash2Icon />
          </Button>
        )}
      </div>
    </fieldset>
  );
}

interface TotalsProps {
  itemsTotal: string | undefined;
  paid: string | undefined;
  currencyCode: string;
}

/** What the items come to and what was paid, and by how much they differ, which they should not. */
function Totals({ itemsTotal, paid, currencyCode }: TotalsProps) {
  if (itemsTotal === undefined) {
    return null;
  }
  const difference = paid === undefined ? undefined : subtractMoney(paid, itemsTotal);
  const off = difference !== undefined && !sameMoney(difference, '0');

  return (
    <div className="grid gap-1 text-sm">
      <p>
        Items come to {formatMoney(itemsTotal, currencyCode)}
        {paid !== undefined && <>, payments to {formatMoney(paid, currencyCode)}</>}.
      </p>
      {off && (
        <p className="text-amber-700 dark:text-amber-400">
          The payments are{' '}
          {formatMoney(
            isNegative(difference) ? subtractMoney('0', difference) : difference,
            currencyCode,
          )}{' '}
          {isNegative(difference) ? 'less' : 'more'} than the items: check both against the receipt.
        </p>
      )}
    </div>
  );
}

interface TagsFieldProps {
  tags: readonly { id: number; name: string }[];
  /** The ids of the tags chosen. */
  chosen: readonly string[];
  /** The names of new tags chosen. */
  newTags: readonly string[];
  onChange: (chosen: string[], newTags: string[]) => void;
}

/** The tags of the expense: any of the user's, and new ones named here. */
function TagsField({ tags, chosen, newTags, onChange }: TagsFieldProps) {
  const id = useId();
  const [name, setName] = useState('');

  /** Chooses the tag of the name typed: one of the user's if they have it, else a new one. */
  const add = () => {
    const typed = name.trim();
    if (typed === '') {
      return;
    }
    const existing = tags.find((tag) => sameName(tag.name, typed));
    if (existing) {
      if (!chosen.includes(String(existing.id))) {
        onChange([...chosen, String(existing.id)], [...newTags]);
      }
    } else if (!newTags.some((each) => sameName(each, typed))) {
      onChange([...chosen], [...newTags, typed]);
    }
    setName('');
  };

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-3 text-sm font-semibold">Tags</legend>
      {tags.length + newTags.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {tags.map((tag) => (
            <TagCheckbox
              key={tag.id}
              label={tag.name}
              checked={chosen.includes(String(tag.id))}
              onCheckedChange={(checked) => {
                onChange(
                  checked
                    ? [...chosen, String(tag.id)]
                    : chosen.filter((each) => each !== String(tag.id)),
                  [...newTags],
                );
              }}
            />
          ))}
          {newTags.map((tagName) => (
            <TagCheckbox
              key={`new-${tagName}`}
              label={`${tagName} (new)`}
              checked
              onCheckedChange={() => {
                onChange(
                  [...chosen],
                  newTags.filter((each) => each !== tagName),
                );
              }}
            />
          ))}
        </ul>
      )}
      <div className="grid gap-2">
        <Label htmlFor={id}>New tag</Label>
        <div className="flex gap-2">
          <Input
            id={id}
            className="max-w-60"
            maxLength={30}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            onKeyDown={(event) => {
              // Adds the tag rather than submitting the form.
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={add}>
            Add tag
          </Button>
        </div>
      </div>
    </fieldset>
  );
}

interface TagCheckboxProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

function TagCheckbox({ label, checked, onCheckedChange }: TagCheckboxProps) {
  const id = useId();
  return (
    <li className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(state) => {
          onCheckedChange(state === true);
        }}
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </li>
  );
}
