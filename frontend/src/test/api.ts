import { http, HttpResponse } from 'msw';

import type {
  CurrencyResponse,
  MonthFlows,
  MonthlySummary,
  NetWorth,
  SpendingSummary,
  Token,
  UserResponse,
} from '@/api/types.gen';
import { zSpendingGroupBy } from '@/api/zod.gen';
import { sumMoney } from '@/lib/money';

/** Canned API answers for tests, typed by the generated client so that they keep the API's shape. */

export const token = {
  access_token: 'access-token',
  token_type: 'bearer',
  expires_in: 900,
} satisfies Token;

export const me = { id: 1, login: 'anna', base_currency_id: 7 } satisfies UserResponse;

/** The user's password, which changing it asks for. */
export const password = 'secret-password';

export const pln = {
  id: 7,
  user_id: 1,
  name: 'Polski Złoty',
  iso_code: 'PLN',
  exchange_rate: '1.00000000',
  is_custom: false,
  updated_at: '2026-12-01T00:00:00Z',
} satisfies CurrencyResponse;

export const netWorth = {
  total: '12345.67',
  own_accounts: '15345.67',
  loan_accounts: '-3000.00',
} satisfies NetWorth;

/** A month of the monthly summary: nothing came in or went out, unless `flows` says so. */
export function monthFlows(month: string, flows: Partial<MonthFlows> = {}): MonthFlows {
  return { month, income: '0.00', spending: '0.00', borrowed: '0.00', net: '0.00', ...flows };
}

/**
 * The monthly summary of the 12 months up to `toMonth`, as the API answers it: nothing in them but
 * what `flows` gives for some of them, by month.
 */
export function monthlySummary(
  toMonth: string,
  flows: Record<string, Partial<MonthFlows>> = {},
): MonthlySummary {
  const [year = 0, number = 1] = toMonth.split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, number - 12 + index, 1));
    const month = date.toISOString().slice(0, 7);
    return monthFlows(month, flows[month]);
  });
  const sum = (field: 'income' | 'spending' | 'borrowed' | 'net') =>
    sumMoney(months.map((each) => each[field]));
  return {
    months,
    total: {
      income: sum('income'),
      spending: sum('spending'),
      borrowed: sum('borrowed'),
      net: sum('net'),
    },
  };
}

/** No spending, by whatever the request groups it by. */
export function noSpending(request: Request): SpendingSummary {
  const groupBy = new URL(request.url).searchParams.get('group_by');
  return {
    group_by: zSpendingGroupBy.parse(groupBy),
    groups: [],
    other: '0.00',
    total: '0.00',
  };
}

/** The refresh token cookie is missing or its session has ended. */
export const signedOut = http.post('/api/auth/refresh', () =>
  HttpResponse.json({ detail: 'Not signed in or session expired' }, { status: 401 }),
);

/** The refresh token cookie is valid. */
export const signedIn = http.post('/api/auth/refresh', () => HttpResponse.json(token));

/** What the dashboard loads, answered only with the access token from `token`. */
export const dashboard = [
  http.get('/api/users/me', ({ request }) =>
    authorized(request) ? HttpResponse.json(me) : unauthorized(),
  ),
  http.get('/api/currencies', ({ request }) =>
    authorized(request) ? HttpResponse.json([pln]) : unauthorized(),
  ),
  http.get('/api/summaries/net-worth', ({ request }) =>
    authorized(request) ? HttpResponse.json(netWorth) : unauthorized(),
  ),
  // A user without accounts yet: the rest of the dashboard waits for them.
  http.get('/api/bank-accounts', ({ request }) =>
    authorized(request) ? HttpResponse.json([]) : unauthorized(),
  ),
  http.get('/api/summaries/monthly', ({ request }) => {
    const toMonth = new URL(request.url).searchParams.get('to_month') ?? '';
    return authorized(request) ? HttpResponse.json(monthlySummary(toMonth)) : unauthorized();
  }),
  http.get('/api/summaries/spending', ({ request }) =>
    authorized(request) ? HttpResponse.json(noSpending(request)) : unauthorized(),
  ),
  http.get('/api/liabilities', ({ request }) =>
    authorized(request) ? HttpResponse.json([]) : unauthorized(),
  ),
];

export function authorized(request: Request): boolean {
  return request.headers.get('Authorization') === `Bearer ${token.access_token}`;
}

export function unauthorized() {
  return HttpResponse.json({ detail: 'Could not validate credentials' }, { status: 401 });
}
