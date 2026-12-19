import { useSuspenseQuery } from '@tanstack/react-query';

import { getCurrenciesOptions, getMeOptions } from '@/api/@tanstack/react-query.gen';
import type { CurrencyResponse } from '@/api/types.gen';

/** A function giving the ISO code of each of the user's currencies, by its id. */
export function useCurrencyCode(): (currencyId: number) => string {
  const { data: codes } = useSuspenseQuery({
    ...getCurrenciesOptions(),
    select: (currencies) => new Map(currencies.map(({ id, iso_code }) => [id, iso_code])),
  });
  return (currencyId) => {
    const code = codes.get(currencyId);
    if (code === undefined) {
      throw new Error(`Currency ${String(currencyId)} is not one of the user's`);
    }
    return code;
  };
}

/** The user's base currency: totals are in it, and the rates of the other currencies. */
export function useBaseCurrency(): CurrencyResponse {
  const { data: me } = useSuspenseQuery(getMeOptions());
  const { data: currencies } = useSuspenseQuery(getCurrenciesOptions());
  const base = currencies.find(({ id }) => id === me.base_currency_id);
  if (!base) {
    throw new Error(`The base currency ${String(me.base_currency_id)} is not one of the user's`);
  }
  return base;
}
