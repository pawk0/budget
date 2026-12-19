import { http, HttpResponse } from 'msw';

import type { CurrencyResponse, NetWorth, Token, UserResponse } from '@/api/types.gen';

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
  http.get('/api/currencies/7', ({ request }) =>
    authorized(request) ? HttpResponse.json(pln) : unauthorized(),
  ),
  http.get('/api/summaries/net-worth', ({ request }) =>
    authorized(request) ? HttpResponse.json(netWorth) : unauthorized(),
  ),
];

export function authorized(request: Request): boolean {
  return request.headers.get('Authorization') === `Bearer ${token.access_token}`;
}

export function unauthorized() {
  return HttpResponse.json({ detail: 'Could not validate credentials' }, { status: 401 });
}
