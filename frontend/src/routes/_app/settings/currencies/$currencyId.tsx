import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { ChevronLeftIcon } from 'lucide-react';

import {
  getCurrenciesOptions,
  getCurrencyOptions,
  getCurrencyRatesOptions,
  getMeOptions,
} from '@/api/@tanstack/react-query.gen';
import type { CurrencyResponse } from '@/api/types.gen';
import { CurrencyDialog } from '@/components/settings/currency-dialog';
import { RatesDialog } from '@/components/settings/rates-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useBaseCurrency } from '@/lib/currencies';
import { formatDate } from '@/lib/dates';
import { plainNumber } from '@/lib/money';

export const Route = createFileRoute('/_app/settings/currencies/$currencyId')({
  params: {
    parse: ({ currencyId }) => {
      const id = Number(currencyId);
      if (!Number.isSafeInteger(id) || id < 1) {
        throw notFound();
      }
      return { currencyId: id };
    },
    stringify: ({ currencyId }) => ({ currencyId: String(currencyId) }),
  },
  loader: async ({ context: { queryClient }, params: { currencyId } }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...currencyOptions(currencyId), staleTime: 'static' }),
      queryClient.query({ ...ratesOptions(currencyId), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getMeOptions(), staleTime: 'static' }),
    ]);
  },
  component: CurrencyPage,
});

function currencyOptions(currencyId: number) {
  return getCurrencyOptions({ path: { currency_id: currencyId } });
}

function ratesOptions(currencyId: number) {
  return getCurrencyRatesOptions({ path: { currency_id: currencyId } });
}

function CurrencyPage() {
  const { currencyId } = Route.useParams();
  const { data: currency } = useSuspenseQuery(currencyOptions(currencyId));
  const base = useBaseCurrency();
  const isBase = currency.id === base.id;

  return (
    <div>
      <Link
        to="/settings/currencies"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeftIcon className="size-4" />
        Currencies
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">
            {currency.iso_code} · {currency.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {isBase && <Badge variant="secondary">Base</Badge>}
            {currency.is_custom && <Badge variant="outline">Custom</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          {!isBase && !currency.is_custom && (
            <RatesDialog
              base={base}
              currencies={[currency]}
              trigger={<Button variant="outline">Enter a rate</Button>}
            />
          )}
          <CurrencyDialog
            base={base}
            currency={currency}
            trigger={<Button variant="outline">Edit</Button>}
          />
        </div>
      </div>

      {isBase ? (
        <p className="mt-6 text-sm text-muted-foreground">
          Your base currency: totals are in it, and the rates of your other currencies.
        </p>
      ) : (
        <RateHistory currency={currency} base={base} />
      )}
    </div>
  );
}

interface RateHistoryProps {
  currency: CurrencyResponse;
  base: CurrencyResponse;
}

function RateHistory({ currency, base }: RateHistoryProps) {
  const { data: rates } = useSuspenseQuery({
    ...ratesOptions(currency.id),
    // The API lists them oldest first; the latest matters most.
    select: (data) => data.toReversed(),
  });

  return (
    <>
      <dl className="mt-6">
        <dt className="text-sm text-muted-foreground">Latest rate</dt>
        <dd className="mt-1 text-2xl font-semibold tabular-nums">
          1 {currency.iso_code} = {plainNumber(currency.exchange_rate)} {base.iso_code}
        </dd>
      </dl>

      <section aria-labelledby="rates" className="mt-10">
        <h2 id="rates" className="text-lg font-semibold">
          Rates
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Each rate applies from its day until the next one; days before the first take the first.
          {currency.is_custom && ' A custom currency’s rate is changed by editing it.'}
        </p>
        {rates.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No rates yet.</p>
        ) : (
          <Table className="mt-2">
            <TableHeader>
              <TableRow>
                <TableHead>From</TableHead>
                <TableHead className="text-right">Rate in {base.iso_code}</TableHead>
                <TableHead>Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rates.map((rate) => (
                <TableRow key={`${rate.rate_date}-${rate.source}`}>
                  <TableCell>{formatDate(rate.rate_date)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {plainNumber(rate.rate)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {rate.source === 'manual'
                      ? 'Entered'
                      : 'Worked out when the base currency changed'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  );
}
