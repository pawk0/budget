import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { account, accountsApi, currency, eur, group } from '@/test/accounts-api';
import { pln, signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

const usd = currency({ id: 9, iso_code: 'USD', name: 'US Dollar', exchange_rate: '3.90000000' });
const points = currency({
  id: 10,
  iso_code: 'PTS',
  name: 'Loyalty points',
  exchange_rate: '0.01000000',
  is_custom: true,
});

/** The base currency, PLN, and three others: EUR in an account, USD, and custom points. */
function someCurrencies() {
  return accountsApi({
    currencies: [usd, points, pln, eur],
    groups: [group(1, 'Banks')],
    accounts: [
      account({ id: 11, name: 'Euro savings', bank_account_group_id: 1, currency_id: eur.id }),
    ],
    rates: {
      [eur.id]: [
        {
          rate_date: '2026-11-02',
          rate: '4.30000000',
          quote_currency_id: pln.id,
          source: 'derived',
        },
        {
          rate_date: '2026-12-01',
          rate: '4.25000000',
          quote_currency_id: pln.id,
          source: 'manual',
        },
      ],
    },
  });
}

/** Sign in and start at `path`, with the API answering from `api`. */
function start(path: string, api: ReturnType<typeof accountsApi>) {
  server.use(signedIn, ...api.handlers);
  return renderApp(path);
}

/** Wait for a dialog to close, which it may have done already. */
async function closed(dialog: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(dialog).not.toBeInTheDocument();
  });
}

function rows(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent);
}

describe('the list of currencies', () => {
  test('has the base currency first, then the others by code, with their latest rates', async () => {
    start('/settings/currencies', someCurrencies());

    await screen.findByRole('heading', { name: 'Currencies' });
    expect(screen.getByRole('columnheader', { name: 'Latest rate in PLN' })).toBeInTheDocument();
    expect(rows()).toEqual([
      'PLNPolski ZłotyBase',
      'EUREuro4.25',
      'PTSLoyalty pointsCustom0.01',
      'USDUS Dollar3.9',
    ]);
    // The base currency is not deleted.
    expect(screen.queryByRole('button', { name: 'Delete PLN' })).not.toBeInTheDocument();
  });

  test('a new currency has a code of three letters and a rate in the base currency', async () => {
    const api = someCurrencies();
    const { user } = start('/settings/currencies', api);

    await user.click(await screen.findByRole('button', { name: 'New currency' }));
    const dialog = await screen.findByRole('dialog', { name: 'New currency' });
    await user.type(within(dialog).getByLabelText('Name'), 'Swiss Franc');
    await user.type(within(dialog).getByLabelText('ISO code'), 'c1');
    await user.click(within(dialog).getByRole('button', { name: 'Add currency' }));

    expect(within(dialog).getByLabelText('ISO code')).toHaveAccessibleDescription(
      'Three letters, such as EUR. At least 3 characters',
    );
    expect(within(dialog).getByLabelText('Rate in PLN')).toHaveAccessibleDescription(
      'How many PLN one unit is worth. Required',
    );
    await user.clear(within(dialog).getByLabelText('ISO code'));
    await user.type(within(dialog).getByLabelText('ISO code'), 'chf');
    await user.type(within(dialog).getByLabelText('Rate in PLN'), '4,5000');
    await user.click(within(dialog).getByRole('button', { name: 'Add currency' }));
    await closed(dialog);

    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/currencies',
        body: { name: 'Swiss Franc', iso_code: 'CHF', is_custom: false, exchange_rate: '4.5' },
      },
    ]);
    expect(screen.getByRole('row', { name: /CHF/ })).toHaveTextContent('CHFSwiss Franc4.5');
  });

  test('an edit sends only what changed, as a currency in use keeps its name', async () => {
    const api = someCurrencies();
    const { user } = start('/settings/currencies', api);

    await user.click(await screen.findByRole('button', { name: 'Edit EUR' }));
    let dialog = await screen.findByRole('dialog', { name: 'Edit EUR' });
    expect(within(dialog).getByLabelText('Rate in PLN')).toHaveValue('4.25');
    await user.clear(within(dialog).getByLabelText('Rate in PLN'));
    await user.type(within(dialog).getByLabelText('Rate in PLN'), '4.3');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    await user.click(screen.getByRole('button', { name: 'Edit PTS' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit PTS' });
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Shop points');
    await user.click(within(dialog).getByLabelText('Custom currency'));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    // Nothing changed: nothing sent.
    await user.click(screen.getByRole('button', { name: 'Edit USD' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit USD' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(api.changes).toEqual([
      { method: 'PATCH', path: '/api/currencies/8', body: { exchange_rate: '4.3' } },
      {
        method: 'PATCH',
        path: '/api/currencies/10',
        body: { name: 'Shop points', is_custom: false },
      },
    ]);
    expect(screen.getByRole('row', { name: /EUR/ })).toHaveTextContent('EUREuro4.3');
  });

  test('the base currency has no rate, and cannot be made custom', async () => {
    const api = someCurrencies();
    const { user } = start('/settings/currencies', api);

    await user.click(await screen.findByRole('button', { name: 'Edit PLN' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit PLN' });
    expect(within(dialog).queryByLabelText('Rate in PLN')).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Custom currency')).not.toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Złoty');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(api.changes).toEqual([
      { method: 'PATCH', path: '/api/currencies/7', body: { name: 'Złoty' } },
    ]);
  });

  test('one that an account is in is not deleted, and says why', async () => {
    const api = someCurrencies();
    const { user } = start('/settings/currencies', api);

    await user.click(await screen.findByRole('button', { name: 'Delete EUR' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Delete EUR?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Cannot delete currency that has associated bank accounts',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await closed(dialog);

    await user.click(screen.getByRole('button', { name: 'Delete USD' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete USD?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await closed(dialog);
    expect(screen.queryByRole('row', { name: /USD/ })).not.toBeInTheDocument();
  });
});

describe('entering exchange rates', () => {
  test('takes the rates of a day for the currencies that have them', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 19, 12, 0));
    const api = someCurrencies();
    const { user } = start('/settings/currencies', api);

    await user.click(await screen.findByRole('button', { name: 'Enter rates' }));
    const dialog = await screen.findByRole('dialog', { name: 'Enter exchange rates' });
    // Neither the base currency nor a custom one.
    expect(within(dialog).getAllByRole('textbox')).toHaveLength(2);
    expect(within(dialog).getByLabelText('EUR in PLN')).toHaveAccessibleDescription('Latest: 4.25');
    expect(within(dialog).getByLabelText('USD in PLN')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-12-19');

    await user.click(within(dialog).getByRole('button', { name: 'Save rates' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Enter at least one rate.');

    await user.type(within(dialog).getByLabelText('USD in PLN'), '3,95x');
    await user.click(within(dialog).getByRole('button', { name: 'Save rates' }));
    expect(within(dialog).getByLabelText('USD in PLN')).toHaveAccessibleDescription(
      'Latest: 3.9 Enter a rate such as 4.2715',
    );

    await user.clear(within(dialog).getByLabelText('Date'));
    await user.type(within(dialog).getByLabelText('Date'), '2026-12-20');
    await user.clear(within(dialog).getByLabelText('USD in PLN'));
    await user.type(within(dialog).getByLabelText('USD in PLN'), '3,95');
    await user.click(within(dialog).getByRole('button', { name: 'Save rates' }));
    expect(within(dialog).getByLabelText('Date')).toHaveAccessibleDescription('Not after today');

    await user.clear(within(dialog).getByLabelText('Date'));
    await user.type(within(dialog).getByLabelText('Date'), '2026-12-18');
    await user.click(within(dialog).getByRole('button', { name: 'Save rates' }));
    await closed(dialog);

    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/currencies/update-rates',
        body: { rate_date: '2026-12-18', updates: [{ iso_code: 'USD', exchange_rate: '3.95' }] },
      },
    ]);
    expect(screen.getByRole('row', { name: /USD/ })).toHaveTextContent('USDUS Dollar3.95');
    vi.useRealTimers();
  });

  test('a currency’s page shows its rates, newest first, and takes one for it alone', async () => {
    const api = someCurrencies();
    const { user } = start('/settings/currencies', api);

    await user.click(await screen.findByRole('link', { name: 'EUR' }));

    expect(await screen.findByRole('heading', { name: 'EUR · Euro' })).toBeInTheDocument();
    expect(screen.getByRole('definition')).toHaveTextContent('1 EUR = 4.25 PLN');
    expect(rows()).toEqual([
      'Dec 1, 20264.25Entered',
      'Nov 2, 20264.3Worked out when the base currency changed',
    ]);

    await user.click(screen.getByRole('button', { name: 'Enter a rate' }));
    const dialog = await screen.findByRole('dialog', { name: 'Enter exchange rates' });
    expect(within(dialog).queryByLabelText('USD in PLN')).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('EUR in PLN'), '4.2');
    await user.click(within(dialog).getByRole('button', { name: 'Save rates' }));
    await closed(dialog);

    expect(api.changes[0]?.body).toMatchObject({
      updates: [{ iso_code: 'EUR', exchange_rate: '4.2' }],
    });
    expect(screen.getByRole('definition')).toHaveTextContent('1 EUR = 4.2 PLN');
  });

  test('a custom currency’s rate is changed by editing it, and the base has none', async () => {
    const { user } = start('/settings/currencies/10', someCurrencies());

    expect(
      await screen.findByRole('heading', { name: 'PTS · Loyalty points' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enter a rate' })).not.toBeInTheDocument();
    expect(screen.getByText(/changed by editing it/)).toBeInTheDocument();
    expect(screen.getByText('No rates yet.')).toBeInTheDocument();

    const settings = screen.getByRole('navigation', { name: 'Settings' });
    await user.click(within(settings).getByRole('link', { name: 'Currencies' }));
    await user.click(await screen.findByRole('link', { name: 'PLN' }));
    expect(await screen.findByText(/Your base currency/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('without other currencies there are no rates to enter', async () => {
    start('/settings/currencies', accountsApi({ currencies: [pln, points] }));

    await screen.findByRole('heading', { name: 'Currencies' });
    expect(screen.queryByRole('button', { name: 'Enter rates' })).not.toBeInTheDocument();
  });
});
