import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { account, accountsApi, eur, group, tag, transfer } from '@/test/accounts-api';
import { signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

const banks = group(1, 'Banks');
const loans = group(2, 'Loans');
const current = account({ id: 11, name: 'Current account', bank_account_group_id: banks.id });
const savings = account({ id: 12, name: 'Savings', bank_account_group_id: banks.id });
const euros = account({
  id: 13,
  name: 'Euro savings',
  bank_account_group_id: banks.id,
  currency_id: eur.id,
});
const mortgage = account({
  id: 14,
  name: 'Mortgage',
  bank_account_group_id: loans.id,
  kind: 'loan',
});

const toSavings = transfer({
  id: 41,
  from_account_id: current.id,
  to_account_id: savings.id,
  amount_in_source_currency: '1000.00',
  transfer_date: '2026-12-10T08:00:00Z',
  note: 'Monthly saving',
});
const toEuros = transfer({
  id: 42,
  from_account_id: current.id,
  to_account_id: euros.id,
  amount_in_source_currency: '425.00',
  amount_in_destination_currency: '100.00',
  transfer_date: '2026-12-05T08:00:00Z',
});
const repayment = transfer({
  id: 43,
  from_account_id: savings.id,
  to_account_id: mortgage.id,
  amount_in_source_currency: '2500.00',
  transfer_date: '2026-11-28T08:00:00Z',
});

function someTransfers() {
  return accountsApi({
    groups: [banks, loans],
    accounts: [current, savings, euros, mortgage],
    transfers: [toSavings, toEuros, repayment],
  });
}

function start(path: string, api: ReturnType<typeof accountsApi>) {
  server.use(signedIn, ...api.handlers);
  return renderApp(path);
}

/** The rows of the table, header first, as text with plain spaces (Intl puts no-break ones). */
function rows(): string[] {
  return screen.getAllByRole('row').map((row) => row.textContent.replace(/\s/g, ' '));
}

async function closed(dialog: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(dialog).not.toBeInTheDocument();
  });
}

async function openNewTransfer(user: ReturnType<typeof renderApp>['user']) {
  await user.click(await screen.findByRole('button', { name: 'New transfer' }));
  return screen.findByRole('dialog', { name: 'New transfer' });
}

describe('the list of transfers', () => {
  test('the main navigation leads to the transfers, newest first', async () => {
    const { user } = start('/', someTransfers());

    await user.click(await screen.findByRole('link', { name: 'Transfers' }));

    expect(await screen.findByRole('heading', { name: 'Transfers' })).toBeInTheDocument();
    expect(rows()).toEqual([
      'DateFromToAmountActions',
      'Dec 10, 2026Current accountMonthly savingSavingsPLN 1,000.00',
      // Into another currency: what was sent, and what arrived.
      'Dec 5, 2026Current accountEuro savingsPLN 425.00€100.00',
      'Nov 28, 2026SavingsMortgagePLN 2,500.00',
    ]);
  });

  test('a transfer needs two accounts', async () => {
    start(
      '/transfers',
      accountsApi({ groups: [banks], accounts: [current, { ...savings, is_visible: false }] }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Not enough accounts yet' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New transfer' })).not.toBeInTheDocument();
  });

  test('two accounts are enough to start', async () => {
    start('/transfers', accountsApi({ groups: [banks], accounts: [current, savings] }));

    expect(await screen.findByRole('heading', { name: 'No transfers yet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New transfer' })).toBeInTheDocument();
  });

  test('an account filter finds transfers out of it and into it', async () => {
    const { user, router } = start('/transfers', someTransfers());

    await user.selectOptions(await screen.findByLabelText('Account'), 'Savings');

    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(rows()[1]).toContain('Monthly saving');
    expect(rows()[2]).toContain('Mortgage');
    expect(router.state.location.search).toEqual({ account: savings.id });

    await user.type(screen.getByLabelText('From date'), '2026-12-01');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
  });
});

describe('recording a transfer', () => {
  test('in one currency, the amount is the same at both ends', async () => {
    const api = someTransfers();
    const { user } = start('/transfers', api);

    const dialog = await openNewTransfer(user);
    // The first two accounts, by group and name.
    expect(within(dialog).getByLabelText('From')).toHaveDisplayValue('Current account');
    expect(within(dialog).getByLabelText('To')).toHaveDisplayValue('Euro savings');
    await user.selectOptions(within(dialog).getByLabelText('From'), 'Savings');
    await user.selectOptions(within(dialog).getByLabelText('To'), 'Mortgage');
    expect(within(dialog).queryByLabelText(/Amount received/)).not.toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('Date'));
    await user.type(within(dialog).getByLabelText('Date'), '2026-12-15');
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '2500');
    await user.click(within(dialog).getByRole('button', { name: 'Add transfer' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/transfers',
        body: {
          from_account_id: savings.id,
          to_account_id: mortgage.id,
          amount_in_source_currency: '2500.00',
          amount_in_destination_currency: '2500.00',
          transfer_date: '2026-12-15T00:00:00Z',
          note: '',
          tag_ids: [],
        },
      },
    ]);
    expect(rows()[1]).toBe('Dec 15, 2026SavingsMortgagePLN 2,500.00');
  });

  test('into another currency, the amount received is asked for', async () => {
    const api = someTransfers();
    const { user } = start('/transfers', api);

    const dialog = await openNewTransfer(user);
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '850');
    await user.click(within(dialog).getByRole('button', { name: 'Add transfer' }));

    const received = within(dialog).getByLabelText('Amount received in EUR');
    expect(received).toHaveAccessibleDescription(
      'What the account it goes to was credited, after the exchange. Required',
    );
    await user.type(received, '200');
    await user.click(within(dialog).getByRole('button', { name: 'Add transfer' }));

    await closed(dialog);
    expect(api.changes[0]?.body).toMatchObject({
      from_account_id: current.id,
      to_account_id: euros.id,
      amount_in_source_currency: '850.00',
      amount_in_destination_currency: '200.00',
    });
  });

  test('the money has to go to another account', async () => {
    const api = someTransfers();
    const { user } = start('/transfers', api);

    const dialog = await openNewTransfer(user);
    await user.selectOptions(within(dialog).getByLabelText('To'), 'Current account');
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '10');
    await user.click(within(dialog).getByRole('button', { name: 'Add transfer' }));

    expect(within(dialog).getByLabelText('To')).toHaveAccessibleDescription(
      'Choose another account than the one the money comes from',
    );
    expect(api.changes).toEqual([]);
  });
});

describe('changing a transfer', () => {
  test('an edit sends the transfer as changed, at the time it had', async () => {
    const api = someTransfers();
    const { user } = start('/transfers', api);

    await user.click(
      await screen.findByRole('button', {
        name: 'Edit transfer from Current account to Euro savings of Dec 5, 2026',
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit transfer' });
    expect(within(dialog).getByLabelText('Amount in PLN')).toHaveValue('425.00');
    expect(within(dialog).getByLabelText('Amount received in EUR')).toHaveValue('100.00');
    await user.clear(within(dialog).getByLabelText('Amount received in EUR'));
    await user.type(within(dialog).getByLabelText('Amount received in EUR'), '99.5');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'PATCH',
        path: `/api/transfers/${String(toEuros.id)}`,
        body: {
          from_account_id: current.id,
          to_account_id: euros.id,
          amount_in_source_currency: '425.00',
          amount_in_destination_currency: '99.50',
          transfer_date: toEuros.transfer_date,
          note: '',
          tag_ids: [],
        },
      },
    ]);
    expect(await screen.findByText('€99.50')).toBeInTheDocument();
  });

  test('a deleted transfer leaves the list', async () => {
    const api = someTransfers();
    const { user } = start('/transfers', api);

    await user.click(
      await screen.findByRole('button', {
        name: 'Delete transfer from Current account to Savings of Dec 10, 2026',
      }),
    );
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveAccessibleName(
      'Delete the transfer from Current account to Savings of Dec 10, 2026?',
    );
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));

    await closed(confirm);
    expect(screen.queryByText('Monthly saving')).not.toBeInTheDocument();
    expect(api.changes).toEqual([
      { method: 'DELETE', path: `/api/transfers/${String(toSavings.id)}`, body: undefined },
    ]);
  });
});

describe('tags of transfers', () => {
  const house = tag(51, 'House');

  function taggedTransfers() {
    return accountsApi({
      groups: [banks, loans],
      accounts: [current, savings, euros, mortgage],
      transfers: [toSavings, toEuros, { ...repayment, tag_ids: [house.id] }],
      tags: [house],
    });
  }

  test('are shown in the list, which filters by one', async () => {
    const { user, router } = start('/transfers', taggedTransfers());

    expect(await screen.findByRole('list', { name: 'Tags' })).toHaveTextContent('House');
    await user.selectOptions(screen.getByLabelText('Tag'), 'House');

    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toBe('Nov 28, 2026SavingsHouseMortgagePLN 2,500.00');
    expect(router.state.location.search).toEqual({ tag: house.id });
  });

  test('a new transfer takes tags, and an edit replaces them', async () => {
    const api = taggedTransfers();
    const { user } = start('/transfers', api);

    let dialog = await openNewTransfer(user);
    await user.click(within(dialog).getByRole('checkbox', { name: 'House' }));
    await user.type(within(dialog).getByLabelText('New tag'), 'Rainy day');
    await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));
    await user.selectOptions(within(dialog).getByLabelText('To'), 'Savings');
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '50');
    await user.click(within(dialog).getByRole('button', { name: 'Add transfer' }));
    await closed(dialog);

    await user.click(
      screen.getByRole('button', {
        name: 'Edit transfer from Savings to Mortgage of Nov 28, 2026',
      }),
    );
    dialog = await screen.findByRole('dialog', { name: 'Edit transfer' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'House' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(api.changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /api/tags',
      'POST /api/transfers',
      `PATCH /api/transfers/${String(repayment.id)}`,
    ]);
    expect(api.changes[1]?.body).toMatchObject({ tag_ids: [house.id, 100] });
    expect(api.changes[2]?.body).toMatchObject({ tag_ids: [] });
  });
});
