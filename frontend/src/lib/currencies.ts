import { useSuspenseQuery } from '@tanstack/react-query';

import { getCurrenciesOptions } from '@/api/@tanstack/react-query.gen';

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
