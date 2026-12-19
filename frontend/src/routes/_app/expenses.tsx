import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { z } from 'zod';

import {
  getAccountGroupsOptions,
  getBankAccountsOptions,
  getCurrenciesOptions,
  getExpensesOptions,
  getMeOptions,
  getProductCategoriesOptions,
  getShopsOptions,
  getTagsOptions,
} from '@/api/@tanstack/react-query.gen';
import { deleteExpense } from '@/api/sdk.gen';
import type { ExpenseResponse } from '@/api/types.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
import { ExpenseDialog } from '@/components/expenses/expense-dialog';
import { AccountFilter, DayFilter, Filters } from '@/components/filters';
import { FormField } from '@/components/form-field';
import { Pager } from '@/components/pager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAccountName } from '@/lib/accounts';
import { categoryPaths } from '@/lib/categories';
import { useCurrencyCode } from '@/lib/currencies';
import { formatDate } from '@/lib/dates';
import { formatMoney, sameMoney } from '@/lib/money';
import { EXPENSE_QUERIES, invalidate } from '@/lib/queries';
import { inOrder, zDaySearch, zIdSearch, zPageSearch } from '@/lib/search';
import { byName } from '@/lib/sort';

/** Expenses on a page. */
const PAGE_SIZE = 50;

const searchSchema = z
  .object({
    /** Only expenses paid, at least in part, from this account. */
    account: zIdSearch,
    /** Only expenses at this shop. */
    shop: zIdSearch,
    /** Only expenses with an item in this product category or one below it. */
    category: zIdSearch,
    /** Only expenses on this day or later. */
    from: zDaySearch,
    /** Only expenses on this day or earlier. */
    to: zDaySearch,
    page: zPageSearch,
  })
  .transform(inOrder);

type ExpenseSearch = z.output<typeof searchSchema>;

export const Route = createFileRoute('/_app/expenses')({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, deps }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...expensesOptions(deps), staleTime: 'static' }),
      queryClient.query({ ...getBankAccountsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getAccountGroupsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getShopsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getProductCategoriesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getTagsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getMeOptions(), staleTime: 'static' }),
    ]);
  },
  component: ExpensesPage,
});

function expensesOptions({ account, shop, category, from, to, page = 1 }: ExpenseSearch) {
  return getExpensesOptions({
    query: {
      bank_account_id: account,
      shop_id: shop,
      product_category_id: category,
      date_from: from,
      date_to: to,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    },
  });
}

function ExpensesPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: expenses } = useSuspenseQuery(expensesOptions(search));
  const { data: accounts } = useSuspenseQuery(getBankAccountsOptions());
  const { data: shops } = useSuspenseQuery({
    ...getShopsOptions(),
    select: (data) => data.toSorted(byName),
  });
  const { data: categories } = useSuspenseQuery({
    ...getProductCategoriesOptions(),
    select: categoryPaths,
  });
  const filtered = [search.account, search.shop, search.category, search.from, search.to].some(
    (value) => value !== undefined,
  );
  const canAdd = accounts.some((account) => account.is_visible);

  /** Change filters, and go back to the first page, as the old page may be past the new end. */
  function filter(change: Partial<ExpenseSearch>) {
    void navigate({ search: (prev) => ({ ...prev, ...change, page: undefined }), replace: true });
  }

  return (
    <section aria-labelledby="expenses">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="expenses" className="text-2xl font-semibold">
          Expenses
        </h1>
        {canAdd && <ExpenseDialog trigger={<Button>New expense</Button>} />}
      </div>

      {expenses.total === 0 && !filtered ? (
        canAdd ? (
          <EmptyState title="No expenses yet">
            Record what you buy: the shop, the items on the receipt and the accounts that paid.
          </EmptyState>
        ) : (
          <EmptyState title="No accounts yet">
            An expense is paid from your accounts.{' '}
            <Link to="/accounts" className="underline underline-offset-4">
              Add an account
            </Link>{' '}
            first.
          </EmptyState>
        )
      ) : (
        <>
          <Filters>
            <AccountFilter
              accounts={accounts}
              value={search.account}
              onChange={(account) => {
                filter({ account });
              }}
            />
            <IdFilter
              label="Shop"
              all="All shops"
              options={shops.map(({ id, name }) => ({ id, label: name }))}
              value={search.shop}
              onChange={(shop) => {
                filter({ shop });
              }}
            />
            <IdFilter
              label="Product category"
              all="All categories"
              options={categories.map(({ id, path }) => ({ id, label: path }))}
              value={search.category}
              onChange={(category) => {
                filter({ category });
              }}
            />
            <DayFilter
              label="From date"
              value={search.from}
              max={search.to}
              onChange={(from) => {
                filter({ from });
              }}
            />
            <DayFilter
              label="To date"
              value={search.to}
              min={search.from}
              onChange={(to) => {
                filter({ to });
              }}
            />
            {filtered && (
              <Button variant="ghost" asChild>
                <Link to="." search={{}} replace>
                  Clear filters
                </Link>
              </Button>
            )}
          </Filters>
          <ExpenseTable expenses={expenses.items} total={expenses.total} filtered={filtered} />
        </>
      )}
    </section>
  );
}

interface IdFilterProps {
  label: string;
  /** The option for no filter: "All shops". */
  all: string;
  options: readonly { id: number; label: string }[];
  value: number | undefined;
  onChange: (id: number | undefined) => void;
}

/** Filters by one of a list of things, such as a shop. */
function IdFilter({ label, all, options, value, onChange }: IdFilterProps) {
  return (
    <FormField label={label}>
      {(control) => (
        <NativeSelect
          {...control}
          value={value === undefined ? '' : String(value)}
          onChange={(event) => {
            const { value: id } = event.target;
            onChange(id === '' ? undefined : Number(id));
          }}
        >
          <NativeSelectOption value="">{all}</NativeSelectOption>
          {options.map(({ id, label: optionLabel }) => (
            <NativeSelectOption key={id} value={String(id)}>
              {optionLabel}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </FormField>
  );
}

interface ExpenseTableProps {
  /** The expenses on this page. */
  expenses: ExpenseResponse[];
  /** Expenses that match the filters, on all pages. */
  total: number;
  filtered: boolean;
}

function ExpenseTable({ expenses, total, filtered }: ExpenseTableProps) {
  const { page = 1 } = Route.useSearch();
  const queryClient = useQueryClient();
  const accountName = useAccountName();
  const currencyCode = useCurrencyCode();
  const { data: accountCurrencies } = useSuspenseQuery({
    ...getBankAccountsOptions(),
    select: (accounts) => new Map(accounts.map(({ id, currency_id }) => [id, currency_id])),
  });
  const { data: shopNames } = useSuspenseQuery({
    ...getShopsOptions(),
    select: (shops) => new Map(shops.map(({ id, name }) => [id, name])),
  });
  const { data: tagNames } = useSuspenseQuery({
    ...getTagsOptions(),
    select: (tags) => new Map(tags.map(({ id, name }) => [id, name])),
  });

  if (expenses.length === 0) {
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        {total === 0 ? (
          filtered && 'No expenses match these filters.'
        ) : (
          <>
            This page is past the end of the list.{' '}
            <Link
              to="."
              search={(prev) => ({ ...prev, page: undefined })}
              className="underline underline-offset-4"
            >
              Go to the newest expenses
            </Link>
          </>
        )}
      </p>
    );
  }

  return (
    <>
      <Table className="mt-6">
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Shop</TableHead>
            <TableHead>Paid from</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {expenses.map((expense) => {
            const date = formatDate(expense.expense_date);
            const shop = shopNames.get(expense.shop_id) ?? 'Unknown shop';
            const code = currencyCode(expense.transaction_currency_id);
            const what = `${shop} expense of ${date}`;
            const splitShown = expense.payment_splits.length > 1;
            return (
              <TableRow key={expense.id}>
                <TableCell className="align-top">{date}</TableCell>
                <TableCell className="align-top whitespace-normal">
                  <div>{shop}</div>
                  {expense.items.length > 0 && (
                    <div className="text-sm text-muted-foreground">
                      {expense.items.length === 1
                        ? '1 item'
                        : `${String(expense.items.length)} items`}
                    </div>
                  )}
                  {expense.note && (
                    <div className="text-sm text-muted-foreground">{expense.note}</div>
                  )}
                  {expense.tag_ids.length > 0 && (
                    <ul aria-label="Tags" className="mt-1 flex flex-wrap gap-1">
                      {expense.tag_ids.map((id) => (
                        <li key={id}>
                          <Badge variant="secondary">{tagNames.get(id) ?? 'Unknown tag'}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </TableCell>
                <TableCell className="align-top whitespace-normal">
                  {expense.payment_splits.map((split) => {
                    const accountCurrency = accountCurrencies.get(split.bank_account_id);
                    const charged =
                      accountCurrency !== undefined &&
                      accountCurrency !== expense.transaction_currency_id;
                    return (
                      <div key={split.id}>
                        {accountName(split.bank_account_id)}
                        {(splitShown || charged) && (
                          <span className="text-muted-foreground">
                            {' '}
                            {charged
                              ? formatMoney(
                                  split.amount_in_bank_account_currency,
                                  currencyCode(accountCurrency),
                                )
                              : formatMoney(split.amount_in_transaction_currency, code)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">
                  <div>{formatMoney(expense.amount_paid, code)}</div>
                  {expense.items.length > 0 &&
                    !sameMoney(expense.items_total, expense.amount_paid) && (
                      <div className="text-sm text-amber-700 dark:text-amber-400">
                        Items {formatMoney(expense.items_total, code)}
                      </div>
                    )}
                </TableCell>
                <TableCell className="w-0 py-1 align-top">
                  <div className="flex justify-end gap-1">
                    <ExpenseDialog
                      expense={expense}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Edit ${what}`}>
                          <PencilIcon />
                        </Button>
                      }
                    />
                    <ConfirmDelete
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Delete ${what}`}>
                          <Trash2Icon />
                        </Button>
                      }
                      title={`Delete the ${what}?`}
                      description="Its items and payments go with it, and the accounts that paid get the money back."
                      onConfirm={async () => {
                        await deleteExpense({
                          path: { expense_id: expense.id },
                          throwOnError: true,
                        });
                        await invalidate(queryClient, EXPENSE_QUERIES);
                      }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pager page={page} total={total} pageSize={PAGE_SIZE} label="Pages of expenses" />
    </>
  );
}
