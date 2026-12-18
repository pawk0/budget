import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';

import { getAccessToken, startSession } from '@/lib/session';
import { token } from '@/test/api';
import { server } from '@/test/server';

/** Answer refreshes with `token`, counting them. */
function countRefreshes(): { count: number } {
  const refreshes = { count: 0 };
  server.use(
    http.post('/api/auth/refresh', () => {
      refreshes.count += 1;
      return HttpResponse.json(token);
    }),
  );
  return refreshes;
}

describe('getAccessToken', () => {
  test('gets a token from the refresh cookie once, then keeps it', async () => {
    const refreshes = countRefreshes();

    expect(await getAccessToken()).toBe('access-token');
    expect(await getAccessToken()).toBe('access-token');
    expect(refreshes.count).toBe(1);
  });

  test('makes one refresh for requests that need a token at the same time', async () => {
    const refreshes = countRefreshes();

    const tokens = await Promise.all([getAccessToken(), getAccessToken(), getAccessToken()]);

    expect(tokens).toEqual(['access-token', 'access-token', 'access-token']);
    expect(refreshes.count).toBe(1);
  });

  test('uses the token signing in gave while it is valid', async () => {
    const refreshes = countRefreshes();
    startSession({ ...token, access_token: 'from-login' });

    expect(await getAccessToken()).toBe('from-login');
    expect(refreshes.count).toBe(0);
  });

  test('refreshes a token about to expire', async () => {
    const refreshes = countRefreshes();
    startSession({ ...token, access_token: 'expiring', expires_in: 10 });

    expect(await getAccessToken()).toBe('access-token');
    expect(refreshes.count).toBe(1);
  });

  test('is undefined when the refresh cookie no longer works', async () => {
    server.use(
      http.post('/api/auth/refresh', () =>
        HttpResponse.json({ detail: 'Not signed in or session expired' }, { status: 401 }),
      ),
    );

    expect(await getAccessToken()).toBeUndefined();
  });

  test('fails when the server cannot answer, rather than signing the user out', async () => {
    server.use(http.post('/api/auth/refresh', () => new HttpResponse(null, { status: 502 })));

    await expect(getAccessToken()).rejects.toThrow('Could not check whether you are signed in');
  });
});
