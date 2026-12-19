import { screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { accountsApi, currency, eur } from '@/test/accounts-api';
import { password, pln, signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

/** Sign in and start at `path`, with the API answering from `api`. */
function start(path: string, api: ReturnType<typeof accountsApi>) {
  server.use(signedIn, ...api.handlers);
  return renderApp(path);
}

describe('the profile', () => {
  test('the login in the header leads to it', async () => {
    const { user } = start('/', accountsApi());

    await user.click(await screen.findByRole('link', { name: 'Profile of anna' }));

    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByLabelText('Login')).toHaveValue('anna');
    expect(screen.getByLabelText('Base currency')).toHaveDisplayValue('PLN – Polski Złoty');
  });

  test('the login is changed, in lower case, unless someone has it', async () => {
    const api = accountsApi();
    const { user } = start('/profile', api);

    const login = await screen.findByLabelText('Login');
    await user.clear(login);
    await user.type(login, 'taken');
    await user.click(screen.getByRole('button', { name: 'Change login' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username already registered');

    await user.clear(login);
    await user.type(login, 'a b');
    await user.click(screen.getByRole('button', { name: 'Change login' }));
    expect(login).toHaveAccessibleDescription(
      'Letters, digits and underscores, starting with a letter or digit; kept in lower case. Not in the expected format',
    );

    await user.clear(login);
    await user.type(login, 'Anna_K');
    await user.click(screen.getByRole('button', { name: 'Change login' }));

    expect(await screen.findByText('Your login is now anna_k.')).toHaveRole('status');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The header shows the new one.
    expect(await screen.findByRole('link', { name: 'Profile of anna_k' })).toBeInTheDocument();
    expect(api.changes.map(({ body }) => body)).toEqual([{ login: 'taken' }, { login: 'Anna_K' }]);
  });

  test('the base currency is one of those that are not custom', async () => {
    const points = currency({ id: 10, iso_code: 'PTS', name: 'Points', is_custom: true });
    const api = accountsApi({ currencies: [pln, eur, points] });
    const { user } = start('/profile', api);

    const select = await screen.findByLabelText('Base currency');
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['EUR – Euro', 'PLN – Polski Złoty']);
    await user.selectOptions(select, 'EUR – Euro');
    await user.click(screen.getByRole('button', { name: 'Change base currency' }));

    expect(await screen.findByText('Totals are now in EUR.')).toHaveRole('status');
    expect(api.changes).toEqual([
      { method: 'PATCH', path: '/api/users/me', body: { base_currency_id: eur.id } },
    ]);
    expect(api.data.me.base_currency_id).toBe(eur.id);
  });

  test('the password is changed given the current one, and the new one twice', async () => {
    const api = accountsApi();
    const { user } = start('/profile', api);

    const current = await screen.findByLabelText('Current password');
    const changed = screen.getByLabelText('New password');
    const repeated = screen.getByLabelText('New password again');
    await user.type(changed, 'new');
    await user.type(repeated, 'other');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(current).toHaveAccessibleDescription('Required');
    expect(changed).toHaveAccessibleDescription('At least 5 characters');
    expect(repeated).toHaveAccessibleDescription('Not the same as the new password');
    expect(api.changes).toEqual([]);

    await user.type(current, 'wrong');
    await user.type(changed, '-password');
    await user.clear(repeated);
    await user.type(repeated, 'new-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect');

    await user.clear(current);
    await user.type(current, password);
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(
      await screen.findByText(
        'Your password has been changed, and you have been signed out everywhere else.',
      ),
    ).toHaveRole('status');
    // Emptied, so that it is not left on screen.
    expect(current).toHaveValue('');
    expect(changed).toHaveValue('');
    expect(api.changes.at(-1)).toEqual({
      method: 'POST',
      path: '/api/users/me/password',
      body: { current_password: password, new_password: 'new-password' },
    });
  });
});
