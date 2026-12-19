import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';

import { getCurrenciesOptions, getMeOptions } from '@/api/@tanstack/react-query.gen';
import { deleteCurrency } from '@/api/sdk.gen';
import type { CurrencyResponse } from '@/api/types.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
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
import { plainNumber } from '@/lib/money';
import { invalidateAll } from '@/lib/queries';

export const Route = createFileRoute('/_app/settings/currencies/')({
  loader: async ({ context: { queryClient } }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
      queryClient.query({ ...getMeOptions(), staleTime: 'static' }),
    ]);
  },
  component: CurrenciesPage,
});

function CurrenciesPage() {
  const base = useBaseCurrency();
  const { data: currencies } = useSuspenseQuery({
    ...getCurrenciesOptions(),
    // The base currency first, then the others by code.
    select: (data) =>
      data.toSorted(
        (a, b) =>
          Number(b.id === base.id) - Number(a.id === base.id) ||
          a.iso_code.localeCompare(b.iso_code),
      ),
  });
  // Custom currencies are not among them: their rate is set one at a time, by editing it.
  const withRates = currencies.filter(({ id, is_custom }) => id !== base.id && !is_custom);

  return (
    <section aria-labelledby="currencies">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="currencies" className="text-2xl font-semibold">
          Currencies
        </h1>
        <div className="flex gap-2">
          {withRates.length > 0 && (
            <RatesDialog
              base={base}
              currencies={withRates}
              trigger={<Button variant="outline">Enter rates</Button>}
            />
          )}
          <CurrencyDialog base={base} trigger={<Button>New currency</Button>} />
        </div>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Totals are in your base currency, {base.iso_code}, which you can change in your{' '}
        <Link to="/profile" className="underline underline-offset-4">
          profile
        </Link>
        . Each amount in another currency is converted at the rate of its day.
      </p>

      <CurrencyTable base={base} currencies={currencies} />
    </section>
  );
}

interface CurrencyTableProps {
  base: CurrencyResponse;
  currencies: CurrencyResponse[];
}

function CurrencyTable({ base, currencies }: CurrencyTableProps) {
  const queryClient = useQueryClient();

  return (
    <Table className="mt-6">
      <TableHeader>
        <TableRow>
          <TableHead>Code</TableHead>
          <TableHead>Name</TableHead>
          <TableHead className="text-right">Latest rate in {base.iso_code}</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {currencies.map((currency) => {
          const isBase = currency.id === base.id;
          return (
            <TableRow key={currency.id}>
              <TableCell className="align-top">
                <Link
                  to="/settings/currencies/$currencyId"
                  params={{ currencyId: currency.id }}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {currency.iso_code}
                </Link>
              </TableCell>
              <TableCell className="align-top">
                <span className="flex flex-wrap items-center gap-2">
                  {currency.name}
                  {isBase && <Badge variant="secondary">Base</Badge>}
                  {currency.is_custom && <Badge variant="outline">Custom</Badge>}
                </span>
              </TableCell>
              <TableCell className="text-right align-top tabular-nums">
                {isBase ? '' : plainNumber(currency.exchange_rate)}
              </TableCell>
              <TableCell className="w-0 py-1 align-top">
                <div className="flex justify-end gap-1">
                  <CurrencyDialog
                    base={base}
                    currency={currency}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Edit ${currency.iso_code}`}>
                        <PencilIcon />
                      </Button>
                    }
                  />
                  {!isBase && (
                    <ConfirmDelete
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${currency.iso_code}`}
                        >
                          <Trash2Icon />
                        </Button>
                      }
                      title={`Delete ${currency.iso_code}?`}
                      description="Only a currency that no account, income or expense is in can be deleted. Its rates go with it."
                      onConfirm={async () => {
                        await deleteCurrency({
                          path: { currency_id: currency.id },
                          throwOnError: true,
                        });
                        await invalidateAll(queryClient);
                      }}
                    />
                  )}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
