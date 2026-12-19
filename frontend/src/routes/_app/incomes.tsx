import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { z } from 'zod';

import {
  getAccountGroupsOptions,
  getBankAccountsOptions,
  getCurrenciesOptions,
  getIncomeCategoriesOptions,
  getIncomesOptions,
  getMeOptions,
} from '@/api/@tanstack/react-query.gen';
import { deleteIncome } from '@/api/sdk.gen';
import type { IncomeResponse } from '@/api/types.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
import { AccountFilter, DayFilter, Filters } from '@/components/filters';
import { FormField } from '@/components/form-field';
import { IncomeDialog } from '@/components/incomes/income-dialog';
import { Pager } from '@/components/pager';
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
import { formatMoney } from '@/lib/money';
import { INCOME_QUERIES, invalidate } from '@/lib/queries';
import { inOrder, zDaySearch, zIdSearch, zPageSearch } from '@/lib/search';

/** Incomes on a page. */
const PAGE_SIZE = 50;

const searchSchema = z
  .object({
    /** Only incomes into this account. */
    account: zIdSearch,
    /** Only incomes in this category or one below it. */
    category: zIdSearch,
    /** Only incomes on this day or later. */
    from: zDaySearch,
    /** Only incomes on this day or earlier. */
    to: zDaySearch,
    page: zPageSearch,
  })
  .transform(inOrder);

type IncomeSearch = z.output<typeof searchSchema>;

export const Route = createFileRoute('/_app/incomes')({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, deps }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...incomesOptions(deps), staleTime: 'static' }),
      queryClient.query({ ...getBankAccountsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getAccountGroupsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getIncomeCategoriesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getMeOptions(), staleTime: 'static' }),
    ]);
  },
  component: IncomesPage,
});

function incomesOptions({ account, category, from, to, page = 1 }: IncomeSearch) {
  return getIncomesOptions({
    query: {
      bank_account_id: account,
      income_category_id: category,
      date_from: from,
      date_to: to,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    },
  });
}

function IncomesPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: incomes } = useSuspenseQuery(incomesOptions(search));
  const { data: accounts } = useSuspenseQuery(getBankAccountsOptions());
  const { data: categories } = useSuspenseQuery({
    ...getIncomeCategoriesOptions(),
    select: categoryPaths,
  });
  const filtered = [search.account, search.category, search.from, search.to].some(
    (value) => value !== undefined,
  );
  const canAdd = accounts.some((account) => account.is_visible);

  /** Change filters, and go back to the first page, as the old page may be past the new end. */
  function filter(change: Partial<IncomeSearch>) {
    void navigate({ search: (prev) => ({ ...prev, ...change, page: undefined }), replace: true });
  }

  return (
    <section aria-labelledby="incomes">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="incomes" className="text-2xl font-semibold">
          Incomes
        </h1>
        {canAdd && <IncomeDialog trigger={<Button>New income</Button>} />}
      </div>

      {incomes.total === 0 && !filtered ? (
        canAdd ? (
          <EmptyState title="No incomes yet">
            Record the money you receive, such as pay, gifts or interest.
          </EmptyState>
        ) : (
          <EmptyState title="No accounts yet">
            An income goes into one of your accounts.{' '}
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
            <FormField label="Category">
              {(control) => (
                <NativeSelect
                  {...control}
                  value={search.category === undefined ? '' : String(search.category)}
                  onChange={(event) => {
                    const { value } = event.target;
                    filter({ category: value === '' ? undefined : Number(value) });
                  }}
                >
                  <NativeSelectOption value="">All categories</NativeSelectOption>
                  {categories.map(({ id, path }) => (
                    <NativeSelectOption key={id} value={String(id)}>
                      {path}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
            </FormField>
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
          <IncomeTable incomes={incomes.items} total={incomes.total} filtered={filtered} />
        </>
      )}
    </section>
  );
}

interface IncomeTableProps {
  /** The incomes on this page. */
  incomes: IncomeResponse[];
  /** Incomes that match the filters, on all pages. */
  total: number;
  filtered: boolean;
}

function IncomeTable({ incomes, total, filtered }: IncomeTableProps) {
  const { page = 1 } = Route.useSearch();
  const queryClient = useQueryClient();
  const accountName = useAccountName();
  const currencyCode = useCurrencyCode();
  const { data: accountCurrencies } = useSuspenseQuery({
    ...getBankAccountsOptions(),
    select: (accounts) => new Map(accounts.map(({ id, currency_id }) => [id, currency_id])),
  });
  const { data: categoryNames } = useSuspenseQuery({
    ...getIncomeCategoriesOptions(),
    select: (categories) => new Map(categoryPaths(categories).map(({ id, path }) => [id, path])),
  });

  if (incomes.length === 0) {
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        {total === 0 ? (
          filtered && 'No incomes match these filters.'
        ) : (
          <>
            This page is past the end of the list.{' '}
            <Link
              to="."
              search={(prev) => ({ ...prev, page: undefined })}
              className="underline underline-offset-4"
            >
              Go to the newest incomes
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
            <TableHead>Category</TableHead>
            <TableHead>Account</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {incomes.map((income) => {
            const date = formatDate(income.income_date);
            const category = categoryNames.get(income.income_category_id) ?? 'Unknown category';
            const accountCurrency = accountCurrencies.get(income.bank_account_id);
            const what = `${category} income of ${date}`;
            return (
              <TableRow key={income.id}>
                <TableCell className="align-top">{date}</TableCell>
                <TableCell className="align-top whitespace-normal">
                  <div>{category}</div>
                  {income.note && (
                    <div className="text-sm text-muted-foreground">{income.note}</div>
                  )}
                </TableCell>
                <TableCell className="align-top">{accountName(income.bank_account_id)}</TableCell>
                <TableCell className="text-right align-top tabular-nums">
                  {accountCurrency !== undefined && (
                    <div>
                      {formatMoney(
                        income.amount_in_bank_account_currency,
                        currencyCode(accountCurrency),
                      )}
                    </div>
                  )}
                  {income.transaction_currency_id !== accountCurrency && (
                    <div className="text-sm text-muted-foreground">
                      {formatMoney(
                        income.amount_in_transaction_currency,
                        currencyCode(income.transaction_currency_id),
                      )}
                    </div>
                  )}
                </TableCell>
                <TableCell className="w-0 py-1 align-top">
                  <div className="flex justify-end gap-1">
                    <IncomeDialog
                      income={income}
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
                      description="The account's balance goes down by its amount."
                      onConfirm={async () => {
                        await deleteIncome({ path: { income_id: income.id }, throwOnError: true });
                        await invalidate(queryClient, INCOME_QUERIES);
                      }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pager page={page} total={total} pageSize={PAGE_SIZE} label="Pages of incomes" />
    </>
  );
}
