import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { z } from 'zod';

import {
  getBankAccountsOptions,
  getCurrenciesOptions,
  getLiabilitiesOptions,
  getMeOptions,
  getMonthlySummaryOptions,
  getNetWorthOptions,
  getSpendingSummaryOptions,
} from '@/api/@tanstack/react-query.gen';
import type { SpendingGroupBy } from '@/api/types.gen';
import { zSpendingGroupBy } from '@/api/zod.gen';
import { MonthlyChart } from '@/components/dashboard/monthly-chart';
import { SpendingBreakdown } from '@/components/dashboard/spending-breakdown';
import { EmptyState } from '@/components/empty-state';
import { RepaidMeter } from '@/components/liabilities/repaid-meter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useBaseCurrency, useCurrencyCode } from '@/lib/currencies';
import { daysOf, formatMonth, monthOf, type YearMonth } from '@/lib/dates';
import { formatMoney, sameMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

/** How the month's spending is broken down when the page's search does not say. */
const DEFAULT_GROUP_BY: SpendingGroupBy = 'shop';

export const Route = createFileRoute('/_app/')({
  // ?spending=tag breaks the month's spending down by tag; by shop without it.
  validateSearch: z.object({ spending: zSpendingGroupBy.optional().catch(undefined) }),
  loaderDeps: ({ search: { spending } }) => ({ groupBy: spending ?? DEFAULT_GROUP_BY }),
  loader: async ({ context: { queryClient }, deps: { groupBy } }) => {
    const month = monthOf();
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...getMeOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getNetWorthOptions(), staleTime: 'static' }),
      queryClient.query({ ...getBankAccountsOptions(), staleTime: 'static' }),
      queryClient.query({ ...monthlyOptions(month), staleTime: 'static' }),
      queryClient.query({ ...spendingOptions(month, groupBy), staleTime: 'static' }),
      queryClient.query({ ...getLiabilitiesOptions(), staleTime: 'static' }),
    ]);
  },
  component: Dashboard,
});

/** The 12 months up to `month`: the API counts back from the month it is given. */
function monthlyOptions(month: YearMonth) {
  return getMonthlySummaryOptions({ query: { to_month: month } });
}

function spendingOptions(month: YearMonth, groupBy: SpendingGroupBy) {
  const { from, to } = daysOf(month);
  return getSpendingSummaryOptions({ query: { date_from: from, date_to: to, group_by: groupBy } });
}

function Dashboard() {
  const { data: accounts } = useSuspenseQuery(getBankAccountsOptions());

  return (
    <div className="grid gap-10">
      <h1 className="sr-only">Overview</h1>
      <NetWorth />
      {accounts.length === 0 ? (
        <EmptyState title="Start with your accounts">
          Add the accounts your money is in, and any loans you are paying off, on{' '}
          <Link to="/accounts" className="underline underline-offset-4">
            Accounts
          </Link>
          . Then record what comes in and goes out, and this page sums it up.
        </EmptyState>
      ) : (
        <>
          <ThisMonth />
          <LastMonths />
          <Liabilities />
        </>
      )}
    </div>
  );
}

function NetWorth() {
  const currency = useBaseCurrency();
  const { data: netWorth } = useSuspenseQuery(getNetWorthOptions());

  return (
    <Section
      title="Net worth"
      description="Accounts included in totals, at the latest exchange rates."
    >
      <Figures
        currencyCode={currency.iso_code}
        figures={[
          { label: 'Total', amount: netWorth.total },
          { label: 'Own accounts', amount: netWorth.own_accounts },
          { label: 'Loans', amount: netWorth.loan_accounts },
        ]}
      />
    </Section>
  );
}

function ThisMonth() {
  const month = monthOf();
  const { spending = DEFAULT_GROUP_BY } = Route.useSearch();
  const navigate = Route.useNavigate();
  const currency = useBaseCurrency();
  const { data: summary } = useSuspenseQuery(monthlyOptions(month));
  const { data: breakdown } = useSuspenseQuery(spendingOptions(month, spending));
  const selectId = useId();
  const flows = summary.months.at(-1) ?? summary.total;

  return (
    <Section
      title="This month"
      description={`${formatMonth(month, 'long')}, in ${currency.iso_code}. Money moved between your own accounts is neither.`}
    >
      <Figures
        currencyCode={currency.iso_code}
        figures={[
          { label: 'Income', amount: flows.income },
          { label: 'Spending', amount: flows.spending },
          { label: 'Net', amount: flows.net },
          ...(sameMoney(flows.borrowed, '0')
            ? []
            : [{ label: 'Borrowed', amount: flows.borrowed }]),
        ]}
      />
      <Card className="mt-4">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Where the money went</CardTitle>
          <div className="flex items-center gap-2">
            <Label htmlFor={selectId} className="font-normal text-muted-foreground">
              Group by
            </Label>
            <NativeSelect
              id={selectId}
              size="sm"
              value={spending}
              onChange={(event) => {
                const groupBy = zSpendingGroupBy.parse(event.target.value);
                void navigate({
                  search: { spending: groupBy === DEFAULT_GROUP_BY ? undefined : groupBy },
                  replace: true,
                  resetScroll: false,
                });
              }}
            >
              <NativeSelectOption value="shop">Shop</NativeSelectOption>
              <NativeSelectOption value="product_category">Category</NativeSelectOption>
              <NativeSelectOption value="tag">Tag</NativeSelectOption>
            </NativeSelect>
          </div>
        </CardHeader>
        <CardContent>
          <SpendingBreakdown summary={breakdown} currencyCode={currency.iso_code} />
        </CardContent>
      </Card>
    </Section>
  );
}

function LastMonths() {
  const currency = useBaseCurrency();
  const { data: summary } = useSuspenseQuery(monthlyOptions(monthOf()));
  const empty = summary.months.every(
    ({ income, spending }) => sameMoney(income, '0') && sameMoney(spending, '0'),
  );

  return (
    <Section title="Last 12 months">
      <Card>
        <CardContent>
          {empty ? (
            <p className="text-sm text-muted-foreground">
              No income or spending in the last 12 months yet.
            </p>
          ) : (
            <MonthlyChart months={summary.months} currencyCode={currency.iso_code} />
          )}
        </CardContent>
      </Card>
    </Section>
  );
}

function Liabilities() {
  const currencyCode = useCurrencyCode();
  const { data: liabilities } = useSuspenseQuery(getLiabilitiesOptions());
  const { data: accounts } = useSuspenseQuery(getBankAccountsOptions());
  const open = liabilities
    .filter(({ is_settled }) => !is_settled)
    .flatMap((liability) => {
      const account = accounts.find(({ id }) => id === liability.bank_account_id);
      return account ? [{ liability, account }] : [];
    })
    .toSorted((a, b) => a.account.name.localeCompare(b.account.name));

  if (open.length === 0) {
    return null;
  }
  return (
    <Section title="Liabilities" description="What is still owed, in each loan's currency.">
      <Card>
        <CardContent>
          <ul aria-label="Liabilities being repaid" className="grid gap-5">
            {open.map(({ liability, account }) => {
              const code = currencyCode(account.currency_id);
              return (
                <li key={liability.id} aria-label={account.name} className="grid gap-2">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-medium">{account.name}</span>
                    <span className="text-sm tabular-nums">
                      <span className="text-muted-foreground">Owed </span>
                      {formatMoney(liability.amount_owed, code)}
                    </span>
                  </div>
                  <RepaidMeter liability={liability} currencyCode={code} />
                </li>
              );
            })}
          </ul>
          <Link
            to="/liabilities"
            className="mt-5 inline-block text-sm underline underline-offset-4"
          >
            All liabilities
          </Link>
        </CardContent>
      </Card>
    </Section>
  );
}

interface SectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

function Section({ title, description, children }: SectionProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="text-xl font-semibold">
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

interface FiguresProps {
  figures: readonly { label: string; amount: string }[];
  currencyCode: string;
}

/** Amounts side by side, each on a card under its label. */
function Figures({ figures, currencyCode }: FiguresProps) {
  return (
    <dl
      className={cn(
        'grid gap-4',
        figures.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3',
      )}
    >
      {figures.map(({ label, amount }) => (
        <Card key={label}>
          <CardHeader>
            <CardDescription>
              <dt>{label}</dt>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dd className="text-2xl font-semibold">{formatMoney(amount, currencyCode)}</dd>
          </CardContent>
        </Card>
      ))}
    </dl>
  );
}
