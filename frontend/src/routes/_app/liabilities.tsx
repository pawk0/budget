import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useId } from 'react';

import {
  getAccountGroupsOptions,
  getBankAccountsOptions,
  getCurrenciesOptions,
  getLiabilitiesOptions,
  getLiabilityCategoriesOptions,
  getProductsOptions,
} from '@/api/@tanstack/react-query.gen';
import { deleteLiability } from '@/api/sdk.gen';
import type { LiabilityResponse } from '@/api/types.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
import { LiabilityDialog } from '@/components/liabilities/liability-dialog';
import { RepaidMeter } from '@/components/liabilities/repaid-meter';
import { Button } from '@/components/ui/button';
import { useCurrencyCode } from '@/lib/currencies';
import { formatDate } from '@/lib/dates';
import { formatMoney, isNegative, percentOf, sameMoney } from '@/lib/money';
import { productLabel } from '@/lib/products';
import { invalidate, LIABILITY_QUERIES } from '@/lib/queries';

export const Route = createFileRoute('/_app/liabilities')({
  loader: async ({ context: { queryClient } }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...getLiabilitiesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getLiabilityCategoriesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getBankAccountsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getAccountGroupsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getProductsOptions(), staleTime: 'static' }),
    ]);
  },
  component: LiabilitiesPage,
});

function LiabilitiesPage() {
  const { data: liabilities } = useSuspenseQuery(getLiabilitiesOptions());
  const { data: accounts } = useSuspenseQuery(getBankAccountsOptions());
  const names = new Map(accounts.map(({ id, name }) => [id, name]));
  const byAccountName = (a: LiabilityResponse, b: LiabilityResponse) =>
    (names.get(a.bank_account_id) ?? '').localeCompare(names.get(b.bank_account_id) ?? '');
  const open = liabilities.filter((each) => !each.is_settled).toSorted(byAccountName);
  const settled = liabilities.filter((each) => each.is_settled).toSorted(byAccountName);
  // A loan account tracks one liability, so a new one needs a loan account without one.
  const taken = new Set(liabilities.map(({ bank_account_id }) => bank_account_id));
  const canAdd = accounts.some(
    ({ id, kind, is_visible }) => kind === 'loan' && is_visible && !taken.has(id),
  );

  return (
    <section aria-labelledby="liabilities">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="liabilities" className="text-2xl font-semibold">
          Liabilities
        </h1>
        {canAdd && <LiabilityDialog trigger={<Button>New liability</Button>} />}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Loans and instalment purchases you are paying off, each tracked by a loan account.
      </p>

      {liabilities.length === 0 ? (
        canAdd ? (
          <EmptyState title="No liabilities yet">
            Add the terms of a loan or an instalment purchase, to follow how much of it you have
            repaid.
          </EmptyState>
        ) : (
          <EmptyState title="No loan accounts yet">
            What you borrow and repay is recorded on a loan account.{' '}
            <Link to="/accounts" className="underline underline-offset-4">
              Add a loan account
            </Link>{' '}
            first.
          </EmptyState>
        )
      ) : (
        <>
          {open.length > 0 && <LiabilityList title="Being repaid" liabilities={open} />}
          {settled.length > 0 && <LiabilityList title="Repaid" liabilities={settled} />}
        </>
      )}
    </section>
  );
}

function LiabilityList({
  title,
  liabilities,
}: {
  title: string;
  liabilities: readonly LiabilityResponse[];
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className="border-b pb-2 font-semibold">
        {title}
      </h2>
      <ul aria-labelledby={headingId} className="divide-y">
        {liabilities.map((liability) => (
          <LiabilityItem key={liability.id} liability={liability} />
        ))}
      </ul>
    </section>
  );
}

function LiabilityItem({ liability }: { liability: LiabilityResponse }) {
  const queryClient = useQueryClient();
  const currencyCode = useCurrencyCode();
  const { data: account } = useSuspenseQuery({
    ...getBankAccountsOptions(),
    select: (accounts) => accounts.find(({ id }) => id === liability.bank_account_id),
  });
  const { data: category } = useSuspenseQuery({
    ...getLiabilityCategoriesOptions(),
    select: (categories) => categories.find(({ id }) => id === liability.liability_category_id),
  });
  const { data: product } = useSuspenseQuery({
    ...getProductsOptions(),
    select: (products) => products.find(({ id }) => id === liability.product_id),
  });
  if (!account) {
    throw new Error(`Account ${String(liability.bank_account_id)} is not one of the user's`);
  }
  const code = currencyCode(account.currency_id);
  const money = (amount: string) => formatMoney(amount, code);
  const borrowedNothing = sameMoney(liability.total_borrowed, '0');

  const terms = [
    category?.name,
    product && productLabel(product),
    `Started ${formatDate(liability.start_date)}`,
    `Agreed ${money(liability.principal_amount)}`,
    installments(liability, money),
  ].filter(Boolean);

  return (
    <li aria-label={account.name} className="grid gap-3 px-2 py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <Link
            to="/accounts/$accountId"
            params={{ accountId: account.id }}
            className="font-medium underline-offset-4 hover:underline"
          >
            {account.name}
          </Link>
          <p className="text-sm text-muted-foreground">{terms.join(' · ')}</p>
          {liability.note && <p className="mt-1 text-sm whitespace-pre-line">{liability.note}</p>}
        </div>
        <div className="flex items-start gap-3">
          <dl className="text-right">
            <dt className="text-sm text-muted-foreground">
              {isNegative(liability.amount_owed) ? 'Overpaid' : 'Owed'}
            </dt>
            <dd className="text-lg font-semibold tabular-nums">
              {money(liability.amount_owed.replace(/^-/, ''))}
            </dd>
          </dl>
          <div className="flex gap-1">
            <LiabilityDialog
              liability={liability}
              trigger={
                <Button variant="ghost" size="icon" aria-label={`Edit ${account.name}`}>
                  <PencilIcon />
                </Button>
              }
            />
            <ConfirmDelete
              trigger={
                <Button variant="ghost" size="icon" aria-label={`Delete ${account.name}`}>
                  <Trash2Icon />
                </Button>
              }
              title={`Delete the liability of ${account.name}?`}
              description="Only its terms are deleted: the loan account and what was recorded on it stay."
              onConfirm={async () => {
                await deleteLiability({
                  path: { liability_id: liability.id },
                  throwOnError: true,
                });
                await invalidate(queryClient, LIABILITY_QUERIES);
              }}
            />
          </div>
        </div>
      </div>
      {borrowedNothing ? (
        <p className="text-sm text-muted-foreground">
          Nothing borrowed yet: record the payout, or the purchase, on {account.name}.
        </p>
      ) : (
        <div className="grid gap-1.5">
          <RepaidMeter liability={liability} currencyCode={code} />
          <p className="text-sm text-muted-foreground tabular-nums">
            {money(liability.total_repaid)} of {money(liability.total_borrowed)} repaid (
            {percentOf(liability.total_repaid, liability.total_borrowed)}%)
          </p>
        </div>
      )}
    </li>
  );
}

/** The instalments agreed, as far as the terms say: "10 instalments of PLN 500.00". */
function installments(
  { installment_count: count, installment_amount: amount }: LiabilityResponse,
  money: (amount: string) => string,
): string | undefined {
  const of = amount === null ? '' : ` of ${money(amount)}`;
  if (count !== null) {
    return `${String(count)} ${count === 1 ? 'instalment' : 'instalments'}${of}`;
  }
  return amount === null ? undefined : `Instalments${of}`;
}
