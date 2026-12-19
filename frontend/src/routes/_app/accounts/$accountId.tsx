import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound, useNavigate } from '@tanstack/react-router';
import { ChevronLeftIcon } from 'lucide-react';
import { z } from 'zod';

import {
  getAccountGroupsOptions,
  getBankAccountHistoryOptions,
  getBankAccountOptions,
  getBankAccountsOptions,
  getBankAccountsQueryKey,
  getCurrenciesOptions,
  getIncomeCategoriesOptions,
  getShopsOptions,
} from '@/api/@tanstack/react-query.gen';
import { deleteBankAccount } from '@/api/sdk.gen';
import type { AccountHistoryEntry, GetBankAccountsResponse } from '@/api/types.gen';
import { AccountDialog } from '@/components/accounts/account-dialog';
import { AccountBadges, AccountBalance } from '@/components/accounts/account-summary';
import { ConfirmDelete } from '@/components/confirm-delete';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrencyCode } from '@/lib/currencies';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { ACCOUNT_QUERIES, invalidate } from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Entries of the history on a page. */
const PAGE_SIZE = 50;

export const Route = createFileRoute('/_app/accounts/$accountId')({
  params: {
    parse: ({ accountId }) => {
      const id = Number(accountId);
      if (!Number.isSafeInteger(id) || id < 1) {
        throw notFound();
      }
      return { accountId: id };
    },
    stringify: ({ accountId }) => ({ accountId: String(accountId) }),
  },
  // ?page=2 is the second page of the history, newest first; the first page has no ?page.
  validateSearch: z.object({ page: z.int().min(2).optional().catch(undefined) }),
  loaderDeps: ({ search: { page } }) => ({ page: page ?? 1 }),
  loader: async ({ context: { queryClient }, params: { accountId }, deps: { page } }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({
        ...getBankAccountOptions({ path: { account_id: accountId } }),
        staleTime: 'static',
      }),
      queryClient.query({ ...historyOptions(accountId, page), staleTime: 'static' }),
      // The account's group and currency, and the names of what the history refers to.
      queryClient.query({ ...getAccountGroupsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getBankAccountsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getIncomeCategoriesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getShopsOptions(), staleTime: 'static' }),
    ]);
  },
  component: AccountPage,
});

function historyOptions(accountId: number, page: number) {
  return getBankAccountHistoryOptions({
    path: { account_id: accountId },
    query: { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
  });
}

function AccountPage() {
  const { accountId } = Route.useParams();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: account } = useSuspenseQuery(
    getBankAccountOptions({ path: { account_id: accountId } }),
  );
  const { data: group } = useSuspenseQuery({
    ...getAccountGroupsOptions(),
    select: (groups) => groups.find(({ id }) => id === account.bank_account_group_id),
  });
  const currencyCode = useCurrencyCode();

  async function deleteAccount() {
    await deleteBankAccount({ path: { account_id: accountId }, throwOnError: true });
    // Off the cached list at once, so that the list does not show it while it is fetched again;
    // and only then away from this page, whose own queries would now fail if fetched again.
    queryClient.setQueryData<GetBankAccountsResponse>(getBankAccountsQueryKey(), (accounts) =>
      accounts?.filter(({ id }) => id !== accountId),
    );
    await navigate({ to: '/accounts' });
    await invalidate(queryClient, ACCOUNT_QUERIES);
  }

  return (
    <div>
      <Link
        to="/accounts"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeftIcon className="size-4" />
        Accounts
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{account.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>
              {group?.name} · {currencyCode(account.currency_id)}
            </span>
            <AccountBadges account={account} />
          </div>
        </div>
        <div className="flex gap-2">
          <AccountDialog account={account} trigger={<Button variant="outline">Edit</Button>} />
          <ConfirmDelete
            trigger={<Button variant="outline">Delete</Button>}
            title={`Delete ${account.name}?`}
            description="Only an account with no incomes, expenses, transfers or liability can be deleted."
            onConfirm={deleteAccount}
          />
        </div>
      </div>
      {account.note && <p className="mt-4 text-sm whitespace-pre-line">{account.note}</p>}

      <dl className="mt-6">
        <dt className="text-sm text-muted-foreground">Balance</dt>
        <dd className="mt-1">
          <AccountBalance account={account} large />
        </dd>
      </dl>

      <History accountId={accountId} currencyCode={currencyCode(account.currency_id)} />
    </div>
  );
}

interface HistoryProps {
  accountId: number;
  /** The account's currency, which the history's amounts are in. */
  currencyCode: string;
}

function History({ accountId, currencyCode }: HistoryProps) {
  const { page = 1 } = Route.useSearch();
  const { data: history } = useSuspenseQuery(historyOptions(accountId, page));
  const describe = useDescribeEntry();

  return (
    <section aria-labelledby="history" className="mt-10">
      <h2 id="history" className="text-lg font-semibold">
        History
      </h2>
      {history.items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {history.total === 0 ? (
            'No money has moved into or out of this account yet.'
          ) : (
            <>
              This page is past the end of the history.{' '}
              <Link from={Route.fullPath} search={{}} className="underline underline-offset-4">
                Go to the newest entries
              </Link>
            </>
          )}
        </p>
      ) : (
        <>
          <Table className="mt-2">
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Details</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.items.map((entry, index) => (
                // An expense paid in two parts from this account is in the history twice.
                <TableRow key={`${entry.kind}-${String(entry.id)}-${String(index)}`}>
                  <TableCell className="align-top">{formatDate(entry.date)}</TableCell>
                  <TableCell className="align-top whitespace-normal">
                    <div>{describe(entry)}</div>
                    {entry.note && (
                      <div className="text-sm text-muted-foreground">{entry.note}</div>
                    )}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right align-top tabular-nums',
                      !entry.amount.startsWith('-') && 'text-emerald-700 dark:text-emerald-400',
                    )}
                  >
                    {formatMoney(entry.amount, currencyCode)}
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">
                    {formatMoney(entry.balance, currencyCode)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pages page={page} total={history.total} />
        </>
      )}
    </section>
  );
}

/** A function that says what an entry of the history was, by the names of what it refers to. */
function useDescribeEntry(): (entry: AccountHistoryEntry) => string {
  const { data: categories } = useSuspenseQuery({ ...getIncomeCategoriesOptions(), select: names });
  const { data: shops } = useSuspenseQuery({ ...getShopsOptions(), select: names });
  const { data: accounts } = useSuspenseQuery({ ...getBankAccountsOptions(), select: names });

  return (entry) => {
    switch (entry.kind) {
      case 'income':
        return withName('Income', categories, entry.income_category_id);
      case 'expense':
        return withName('Expense', shops, entry.shop_id);
      case 'transfer_in':
        return withName('Transfer from', accounts, entry.other_account_id, ' ');
      case 'transfer_out':
        return withName('Transfer to', accounts, entry.other_account_id, ' ');
    }
  };
}

function names(things: readonly { id: number; name: string }[]): Map<number, string> {
  return new Map(things.map(({ id, name }) => [id, name]));
}

/** "Income: Salary", or only "Income" if the name is unknown. */
function withName(
  label: string,
  namesById: Map<number, string>,
  id: number | null,
  separator = ': ',
): string {
  const name = id === null ? undefined : namesById.get(id);
  return name === undefined ? label : `${label}${separator}${name}`;
}

interface PagesProps {
  page: number;
  /** Entries in the whole history. */
  total: number;
}

/** Links to the newer and older pages of the history, when it has more than one. */
function Pages({ page, total }: PagesProps) {
  if (total <= PAGE_SIZE) {
    return null;
  }
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, total);
  const newer = page > 2 ? page - 1 : undefined;

  return (
    <nav aria-label="Pages of the history" className="mt-4 flex items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground">
        {first}–{last} of {total}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button variant="outline" size="sm" asChild>
            <Link from={Route.fullPath} search={{ page: newer }}>
              Newer
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Newer
          </Button>
        )}
        {last < total ? (
          <Button variant="outline" size="sm" asChild>
            <Link from={Route.fullPath} search={{ page: page + 1 }}>
              Older
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Older
          </Button>
        )}
      </div>
    </nav>
  );
}
