import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';

import { dashboard, signedIn, signedOut, token } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

/** The text of each amount on the dashboard, by its label, with plain spaces. */
async function amounts(): Promise<Record<string, string>> {
  const terms = await screen.findAllByRole('term');
  return Object.fromEntries(
    terms.map((term) => {
      const card = term.closest<HTMLElement>('[data-slot="card"]');
      const value = card ? within(card).getByRole('definition').textContent : '';
      return [term.textContent, value.replace(/[\u00a0\u202f]/g, ' ')];
    }),
  );
}

describe('signing in', () => {
  test('a visitor who is not signed in is sent to sign in', async () => {
    server.use(signedOut);
    const { router } = renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  test('signing in shows the net worth in the base currency', async () => {
    let form: URLSearchParams | undefined;
    server.use(
      signedOut,
      http.post('/api/auth/login', async ({ request }) => {
        form = new URLSearchParams(await request.text());
        return HttpResponse.json(token);
      }),
      ...dashboard,
    );
    const { user } = renderApp('/');

    await user.type(await screen.findByLabelText('Login'), 'anna');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Net worth' })).toBeInTheDocument();
    expect(form?.get('username')).toBe('anna');
    expect(form?.get('password')).toBe('secret');
    expect(await amounts()).toEqual({
      Total: 'PLN 12,345.67',
      'Own accounts': 'PLN 15,345.67',
      Loans: '-PLN 3,000.00',
    });
  });

  test('a wrong password shows why signing in failed', async () => {
    server.use(
      signedOut,
      http.post('/api/auth/login', () =>
        HttpResponse.json({ detail: 'Incorrect username or password' }, { status: 401 }),
      ),
    );
    const { user } = renderApp('/login');

    await user.type(await screen.findByLabelText('Login'), 'anna');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect username or password');
  });

  test('empty fields are caught before anything is sent', async () => {
    server.use(signedOut);
    const { user } = renderApp('/login');

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(await screen.findAllByText('Required')).toHaveLength(2);
    expect(screen.getByLabelText('Login')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('signed in', () => {
  test('signing out ends the session and returns to sign in', async () => {
    let loggedOut = false;
    server.use(
      signedIn,
      ...dashboard,
      http.post('/api/auth/logout', () => {
        loggedOut = true;
        server.use(signedOut);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(loggedOut).toBe(true);
  });

  test('a signed-in user who opens the sign-in page goes where it would have led', async () => {
    server.use(signedIn, ...dashboard);
    const { router } = renderApp('/login?redirect=/');

    expect(await screen.findByRole('heading', { name: 'Net worth' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
