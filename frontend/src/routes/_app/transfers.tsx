import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { z } from 'zod';

import {
  getAccountGroupsOptions,
  getBankAccountsOptions,
  getCurrenciesOptions,
  getTagsOptions,
  getTransfersOptions,
} from '@/api/@tanstack/react-query.gen';
import { deleteTransfer } from '@/api/sdk.gen';
import type { TransferResponse } from '@/api/types.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
import { AccountFilter, DayFilter, Filters, TagFilter } from '@/components/filters';
import { Pager } from '@/components/pager';
import { TagBadges } from '@/components/tags';
import { TransferDialog } from '@/components/transfers/transfer-dialog';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAccountName } from '@/lib/accounts';
import { useCurrencyCode } from '@/lib/currencies';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { invalidate, TRANSFER_QUERIES } from '@/lib/queries';
import { inOrder, zDaySearch, zIdSearch, zPageSearch } from '@/lib/search';

/** Transfers on a page. */
const PAGE_SIZE = 50;

const searchSchema = z
  .object({
    /** Only transfers out of or into this account. */
    account: zIdSearch,
    /** Only transfers with this tag. */
    tag: zIdSearch,
    /** Only transfers on this day or later. */
    from: zDaySearch,
    /** Only transfers on this day or earlier. */
    to: zDaySearch,
    page: zPageSearch,
  })
  .transform(inOrder);

type TransferSearch = z.output<typeof searchSchema>;

export const Route = createFileRoute('/_app/transfers')({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, deps }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...transfersOptions(deps), staleTime: 'static' }),
      queryClient.query({ ...getBankAccountsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getAccountGroupsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getTagsOptions(), staleTime: 'static' }),
    ]);
  },
  component: TransfersPage,
});

function transfersOptions({ account, tag, from, to, page = 1 }: TransferSearch) {
  return getTransfersOptions({
    query: {
      bank_account_id: account,
      tag_id: tag,
      date_from: from,
      date_to: to,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    },
  });
}

function TransfersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: transfers } = useSuspenseQuery(transfersOptions(search));
  const { data: accounts } = useSuspenseQuery(getBankAccountsOptions());
  const filtered = [search.account, search.tag, search.from, search.to].some(
    (value) => value !== undefined,
  );
  // A transfer needs two accounts to move money between.
  const canAdd = accounts.filter((account) => account.is_visible).length >= 2;

  /** Change filters, and go back to the first page, as the old page may be past the new end. */
  function filter(change: Partial<TransferSearch>) {
    void navigate({ search: (prev) => ({ ...prev, ...change, page: undefined }), replace: true });
  }

  return (
    <section aria-labelledby="transfers">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="transfers" className="text-2xl font-semibold">
          Transfers
        </h1>
        {canAdd && <TransferDialog trigger={<Button>New transfer</Button>} />}
      </div>

      {transfers.total === 0 && !filtered ? (
        canAdd ? (
          <EmptyState title="No transfers yet">
            Record money you move between your accounts, such as into savings or onto a loan.
          </EmptyState>
        ) : (
          <EmptyState title="Not enough accounts yet">
            A transfer moves money between two of your accounts.{' '}
            <Link to="/accounts" className="underline underline-offset-4">
              Add your accounts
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
            <TagFilter
              value={search.tag}
              onChange={(tag) => {
                filter({ tag });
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
          <TransferTable transfers={transfers.items} total={transfers.total} filtered={filtered} />
        </>
      )}
    </section>
  );
}

interface TransferTableProps {
  /** The transfers on this page. */
  transfers: TransferResponse[];
  /** Transfers that match the filters, on all pages. */
  total: number;
  filtered: boolean;
}

function TransferTable({ transfers, total, filtered }: TransferTableProps) {
  const { page = 1 } = Route.useSearch();
  const queryClient = useQueryClient();
  const accountName = useAccountName();
  const currencyCode = useCurrencyCode();
  const { data: accountCurrencies } = useSuspenseQuery({
    ...getBankAccountsOptions(),
    select: (accounts) => new Map(accounts.map(({ id, currency_id }) => [id, currency_id])),
  });

  if (transfers.length === 0) {
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        {total === 0 ? (
          filtered && 'No transfers match these filters.'
        ) : (
          <>
            This page is past the end of the list.{' '}
            <Link
              to="."
              search={(prev) => ({ ...prev, page: undefined })}
              className="underline underline-offset-4"
            >
              Go to the newest transfers
            </Link>
          </>
        )}
      </p>
    );
  }

  /** An amount in the currency of an account. */
  function inCurrencyOf(accountId: number, amount: string): string | undefined {
    const currencyId = accountCurrencies.get(accountId);
    return currencyId === undefined ? undefined : formatMoney(amount, currencyCode(currencyId));
  }

  return (
    <>
      <Table className="mt-6">
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>From</TableHead>
            <TableHead>To</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transfers.map((transfer) => {
            const date = formatDate(transfer.transfer_date);
            const from = accountName(transfer.from_account_id);
            const to = accountName(transfer.to_account_id);
            const sent = inCurrencyOf(transfer.from_account_id, transfer.amount_in_source_currency);
            const received = inCurrencyOf(
              transfer.to_account_id,
              transfer.amount_in_destination_currency,
            );
            const what = `transfer from ${from} to ${to} of ${date}`;
            return (
              <TableRow key={transfer.id}>
                <TableCell className="align-top">{date}</TableCell>
                <TableCell className="align-top whitespace-normal">
                  <div>{from}</div>
                  {transfer.note && (
                    <div className="text-sm text-muted-foreground">{transfer.note}</div>
                  )}
                  <TagBadges tagIds={transfer.tag_ids} />
                </TableCell>
                <TableCell className="align-top">{to}</TableCell>
                <TableCell className="text-right align-top tabular-nums">
                  <div>{sent}</div>
                  {/* In another currency, what arrived too. */}
                  {received !== undefined &&
                    accountCurrencies.get(transfer.from_account_id) !==
                      accountCurrencies.get(transfer.to_account_id) && (
                      <div className="text-sm text-muted-foreground">{received}</div>
                    )}
                </TableCell>
                <TableCell className="w-0 py-1 align-top">
                  <div className="flex justify-end gap-1">
                    <TransferDialog
                      transfer={transfer}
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
                      description="The money goes back to the account it came from."
                      onConfirm={async () => {
                        await deleteTransfer({
                          path: { transfer_id: transfer.id },
                          throwOnError: true,
                        });
                        await invalidate(queryClient, TRANSFER_QUERIES);
                      }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pager page={page} total={total} pageSize={PAGE_SIZE} label="Pages of transfers" />
    </>
  );
}
