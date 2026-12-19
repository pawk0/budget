import { http, HttpResponse } from 'msw';
import { describe, expect, test, vi } from 'vitest';

import { getMe } from '@/api/sdk.gen';
import { configureApiClient, errorMessage } from '@/lib/api';
import { getAccessToken, startSession } from '@/lib/session';
import { me, signedOut, token, unauthorized } from '@/test/api';
import { server } from '@/test/server';

describe('configureApiClient', () => {
  test('sends the access token with requests that need one', async () => {
    const disconnect = configureApiClient(() => undefined);
    startSession(token);
    server.use(
      http.get('/api/users/me', ({ request }) =>
        request.headers.get('Authorization') === 'Bearer access-token'
          ? HttpResponse.json(me)
          : unauthorized(),
      ),
    );

    const { data } = await getMe();

    expect(data).toEqual(me);
    disconnect();
  });

  test('ends the session when the server rejects its token', async () => {
    const onSignedOut = vi.fn<() => void>();
    const disconnect = configureApiClient(onSignedOut);
    startSession(token);
    server.use(
      http.get('/api/users/me', () => unauthorized()),
      signedOut,
    );

    await getMe();

    expect(onSignedOut).toHaveBeenCalledOnce();
    // The token is gone, and the refresh cookie no longer works.
    expect(await getAccessToken()).toBeUndefined();
    disconnect();
  });
});

describe('errorMessage', () => {
  test("is the API's detail", () => {
    expect(errorMessage({ detail: 'Incorrect username or password' })).toBe(
      'Incorrect username or password',
    );
  });

  test('joins the messages of a validation error', () => {
    const error = {
      detail: [
        { loc: ['body', 'login'], msg: 'String should have at least 3 characters', type: 'x' },
        { loc: ['body', 'password'], msg: 'Field required', type: 'missing' },
      ],
    };
    expect(errorMessage(error)).toBe('String should have at least 3 characters. Field required');
  });

  test('is a generic message for anything else', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe('Something went wrong. Try again.');
    expect(errorMessage({ detail: [] })).toBe('Something went wrong. Try again.');
  });
});
