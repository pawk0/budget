import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';

import {
  getCurrencyOptions,
  getMeOptions,
  getNetWorthOptions,
} from '@/api/@tanstack/react-query.gen';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { formatMoney } from '@/lib/money';

export const Route = createFileRoute('/_app/')({
  loader: async ({ context: { queryClient } }) => {
    // As in the _app loader: cached data where there is any.
    const me = await queryClient.query({ ...getMeOptions(), staleTime: 'static' });
    await Promise.all([
      queryClient.query({ ...getNetWorthOptions(), staleTime: 'static' }),
      queryClient.query({ ...baseCurrencyOptions(me.base_currency_id), staleTime: 'static' }),
    ]);
  },
  component: Dashboard,
});

function baseCurrencyOptions(currencyId: number) {
  return getCurrencyOptions({ path: { currency_id: currencyId } });
}

function Dashboard() {
  const { data: me } = useSuspenseQuery(getMeOptions());
  const { data: currency } = useSuspenseQuery(baseCurrencyOptions(me.base_currency_id));
  const { data: netWorth } = useSuspenseQuery(getNetWorthOptions());

  const amounts = [
    { label: 'Total', amount: netWorth.total },
    { label: 'Own accounts', amount: netWorth.own_accounts },
    { label: 'Loans', amount: netWorth.loan_accounts },
  ];

  return (
    <section aria-labelledby="net-worth">
      <h1 id="net-worth" className="text-2xl font-semibold">
        Net worth
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Accounts included in totals, at the latest exchange rates.
      </p>
      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        {amounts.map(({ label, amount }) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription>
                <dt>{label}</dt>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dd className="text-2xl font-semibold tabular-nums">
                {formatMoney(amount, currency.iso_code)}
              </dd>
            </CardContent>
          </Card>
        ))}
      </dl>
    </section>
  );
}
