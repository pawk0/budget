import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';

import type { AccountHistoryEntry } from '@/api/types.gen';
import { account, accountsApi, eur, group } from '@/test/accounts-api';
import { me, pln, signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

const banks = group(1, 'Banks', 'Current and savings accounts');
const cash = group(2, 'Cash');

const current = account({
  id: 11,
  name: 'Current account',
  bank_account_group_id: banks.id,
  balance: '3626.55',
  balance_in_user_currency: '3626.55',
});
const savings = account({
  id: 12,
  name: 'Euro savings',
  bank_account_group_id: banks.id,
  currency_id: eur.id,
  balance: '1000.00',
  balance_in_user_currency: '4250.00',
});
const oldAccount = account({ id: 13, name: 'Old account', bank_account_group_id: banks.id });
const wallet = account({ id: 14, name: 'Wallet', bank_account_group_id: cash.id });

/** The user's accounts, one of them hidden, in two groups. */
function someAccounts() {
  return accountsApi({
    groups: [cash, banks],
    accounts: [current, savings, { ...oldAccount, is_visible: false }, wallet],
  });
}

/** Sign in and start at `path`, with the API answering from `api`. */
function start(path: string, api: ReturnType<typeof accountsApi>) {
  server.use(signedIn, ...api.handlers);
  return renderApp(path);
}

function region(name: string): HTMLElement {
  return screen.getByRole('region', { name });
}

/** Wait for a dialog to close, which it may have done already. */
async function closed(dialog: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(dialog).not.toBeInTheDocument();
  });
}

describe('the list of accounts', () => {
  test('the main navigation leads to the accounts, by group, with their balances', async () => {
    const { user } = start('/', someAccounts());

    await user.click(await screen.findByRole('link', { name: 'Accounts' }));

    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Accounts' })).toHaveAttribute('aria-current', 'page');
    // Groups and their accounts by name.
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Banks',
      'Cash',
    ]);
    const inBanks = within(region('Banks')).getAllByRole('link');
    expect(inBanks.map((link) => link.textContent)).toEqual([
      expect.stringContaining('Current account'),
      expect.stringContaining('Euro savings'),
    ]);
    expect(inBanks[0]).toHaveTextContent('PLN 3,626.55');
    // In another currency, and in the base currency below.
    expect(inBanks[1]).toHaveTextContent('€1,000.00PLN 4,250.00');
    expect(within(region('Banks')).getByText('Current and savings accounts')).toBeInTheDocument();
    expect(within(region('Cash')).getByRole('link')).toHaveTextContent('Wallet');
  });

  test('hidden accounts show only when asked for', async () => {
    const { user, router } = start('/accounts', someAccounts());

    await user.click(await screen.findByLabelText('Show hidden accounts (1)'));

    const hidden = await screen.findByRole('link', { name: /Old account/ });
    expect(hidden).toHaveTextContent('Hidden');
    expect(router.state.location.search).toEqual({ hidden: true });

    await user.click(screen.getByLabelText('Show hidden accounts (1)'));

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Old account/ })).not.toBeInTheDocument();
    });
    expect(router.state.location.search).toEqual({});
  });

  test('a new user creates their first account and its group in one go', async () => {
    const api = accountsApi();
    const { user } = start('/accounts', api);

    expect(await screen.findByRole('heading', { name: 'No accounts yet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New account' });
    // No group to choose from yet: the account names its first one.
    expect(within(dialog).queryByRole('combobox', { name: 'Group' })).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Name'), 'Current account');
    await user.type(within(dialog).getByRole('textbox', { name: 'Group' }), 'Banks');
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      { method: 'POST', path: '/api/account-groups', body: { name: 'Banks' } },
      {
        method: 'POST',
        path: '/api/bank-accounts',
        body: {
          name: 'Current account',
          bank_account_group_id: 100,
          currency_id: pln.id,
          kind: 'own',
          is_included_in_total: true,
          is_visible: true,
          note: '',
        },
      },
    ]);
    expect(within(region('Banks')).getByRole('link')).toHaveTextContent('Current account');
  });

  test('an account in an existing group can be a loan, in another currency', async () => {
    const api = someAccounts();
    const { user } = start('/accounts', api);

    await user.click(await screen.findByRole('button', { name: 'New account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New account' });
    // The first group by name is chosen to begin with, and the base currency.
    expect(within(dialog).getByRole('combobox', { name: 'Group' })).toHaveDisplayValue('Banks');
    expect(within(dialog).getByRole('combobox', { name: 'Currency' })).toHaveDisplayValue(
      'PLN – Polski Złoty',
    );
    await user.type(within(dialog).getByLabelText('Name'), 'Car loan');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Group' }), 'Cash');
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Currency' }),
      'EUR – Euro',
    );
    await user.click(within(dialog).getByRole('radio', { name: 'Loan' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Count in net worth' }));
    await user.type(within(dialog).getByLabelText('Note'), 'Five years');
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/bank-accounts',
        body: {
          name: 'Car loan',
          bank_account_group_id: cash.id,
          currency_id: eur.id,
          kind: 'loan',
          is_included_in_total: false,
          is_visible: true,
          note: 'Five years',
        },
      },
    ]);
    const loan = within(region('Cash')).getByRole('link', { name: /Car loan/ });
    expect(loan).toHaveTextContent('Loan');
    expect(loan).toHaveTextContent('Not in net worth');
  });

  test('the fields are checked before anything is sent', async () => {
    const api = someAccounts();
    const { user } = start('/accounts', api);

    await user.click(await screen.findByRole('button', { name: 'New account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New account' });
    await user.type(within(dialog).getByLabelText('Name'), 'ab');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Group' }), 'New group…');
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }));

    // The account's name, and the new group's.
    expect(await within(dialog).findAllByText('At least 3 characters')).toHaveLength(2);
    expect(within(dialog).getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('New group')).toHaveAttribute('aria-invalid', 'true');
    expect(api.changes).toEqual([]);
  });

  test('a new group stays chosen when its account is refused, so it is not made twice', async () => {
    const api = someAccounts();
    const { user } = start('/accounts', api);

    await user.click(await screen.findByRole('button', { name: 'New account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New account' });
    // A name already taken.
    await user.type(within(dialog).getByLabelText('Name'), 'Wallet');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Group' }), 'New group…');
    await user.type(within(dialog).getByLabelText('New group'), 'Cards');
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Bank account with this name already exists',
    );
    expect(within(dialog).getByRole('combobox', { name: 'Group' })).toHaveDisplayValue('Cards');
    expect(within(dialog).queryByLabelText('New group')).not.toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Credit card');
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }));

    await closed(dialog);
    expect(api.changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /api/account-groups',
      'POST /api/bank-accounts',
      'POST /api/bank-accounts',
    ]);
    expect(within(region('Cards')).getByRole('link')).toHaveTextContent('Credit card');
  });

  test('a group is renamed', async () => {
    const api = someAccounts();
    const { user } = start('/accounts', api);

    await user.click(await screen.findByRole('button', { name: 'Edit Cash' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit group' });
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Cash and cards');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'PATCH',
        path: '/api/account-groups/2',
        body: { name: 'Cash and cards', note: '' },
      },
    ]);
    expect(region('Cash and cards')).toBeInTheDocument();
  });

  test('a group is deleted once it has no accounts', async () => {
    const api = accountsApi({ groups: [banks, cash], accounts: [current] });
    const { user } = start('/accounts', api);

    await user.click(await screen.findByRole('button', { name: 'Delete Banks' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Delete Banks?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Cannot delete account group that has bank accounts',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Delete Cash' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete Cash?' });
    // The last attempt's refusal is gone.
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await closed(dialog);
    expect(screen.queryByRole('region', { name: 'Cash' })).not.toBeInTheDocument();
    expect(api.changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'DELETE /api/account-groups/1',
      'DELETE /api/account-groups/2',
    ]);
  });
});

/** An entry of a history, with what `fields` changes. */
function entry(fields: Partial<AccountHistoryEntry> & Pick<AccountHistoryEntry, 'kind' | 'id'>) {
  return {
    date: '2026-12-01T09:00:00Z',
    amount: '0.00',
    balance: '0.00',
    note: '',
    income_category_id: null,
    shop_id: null,
    other_account_id: null,
    ...fields,
  } satisfies AccountHistoryEntry;
}

/** The text of each cell of the history, row by row, header first. */
function historyRows(): string[][] {
  return within(screen.getByRole('table'))
    .getAllByRole('row')
    .map((row) =>
      Array.from(row.querySelectorAll('th, td'), (cell) =>
        cell.textContent.replace(/[\u00a0\u202f]/g, ' '),
      ),
    );
}

describe('an account', () => {
  test('shows its balance and history, with the names of what each entry refers to', async () => {
    const api = someAccounts();
    api.data.incomeCategories = [
      { id: 1, user_id: me.id, name: 'Salary', note: '', parent_id: null },
    ];
    api.data.shops = [{ id: 2, user_id: me.id, name: 'Corner shop', note: '' }];
    api.data.history[current.id] = [
      entry({
        kind: 'transfer_out',
        id: 3,
        date: '2026-12-10T08:00:00Z',
        amount: '-4250.00',
        balance: '3626.55',
        other_account_id: savings.id,
      }),
      entry({
        kind: 'expense',
        id: 2,
        date: '2026-12-05T23:30:00Z',
        amount: '-123.45',
        balance: '7876.55',
        shop_id: 2,
        note: 'Groceries',
      }),
      entry({
        kind: 'transfer_in',
        id: 4,
        amount: '0.00',
        balance: '8000.00',
        other_account_id: wallet.id,
      }),
      entry({
        kind: 'income',
        id: 1,
        amount: '8000.00',
        balance: '8000.00',
        income_category_id: 1,
        note: 'December pay',
      }),
    ];
    const { user } = start('/accounts', api);

    await user.click(await screen.findByRole('link', { name: /Current account/ }));

    expect(await screen.findByRole('heading', { name: 'Current account' })).toBeInTheDocument();
    expect(screen.getByText('Banks · PLN')).toBeInTheDocument();
    expect(screen.getByRole('definition')).toHaveTextContent('PLN 3,626.55');
    expect(historyRows()).toEqual([
      ['Date', 'Details', 'Amount', 'Balance'],
      ['Dec 10, 2026', 'Transfer to Euro savings', '-PLN 4,250.00', 'PLN 3,626.55'],
      // A day in UTC, as the API counts days.
      ['Dec 5, 2026', 'Expense: Corner shopGroceries', '-PLN 123.45', 'PLN 7,876.55'],
      ['Dec 1, 2026', 'Transfer from Wallet', 'PLN 0.00', 'PLN 8,000.00'],
      ['Dec 1, 2026', 'Income: SalaryDecember pay', 'PLN 8,000.00', 'PLN 8,000.00'],
    ]);
    // One page only.
    expect(screen.queryByRole('navigation', { name: 'Pages of the history' })).toBeNull();
  });

  test('an account with no history says so', async () => {
    start(`/accounts/${String(wallet.id)}`, someAccounts());

    expect(
      await screen.findByText('No money has moved into or out of this account yet.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('a long history is paged, newest first', async () => {
    const api = someAccounts();
    api.data.history[current.id] = Array.from({ length: 120 }, (_, index) =>
      entry({ kind: 'income', id: 120 - index, note: `Income ${String(120 - index)}` }),
    );
    const { user, router } = start(`/accounts/${String(current.id)}`, api);

    const pages = await screen.findByRole('navigation', { name: 'Pages of the history' });
    expect(pages).toHaveTextContent('1–50 of 120');
    expect(within(pages).getByRole('button', { name: 'Newer' })).toBeDisabled();
    expect(historyRows()[1]?.[1]).toContain('Income 120');

    await user.click(within(pages).getByRole('link', { name: 'Older' }));
    expect(await screen.findByText('51–100 of 120')).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ page: 2 });
    expect(historyRows()[1]?.[1]).toContain('Income 70');

    await user.click(screen.getByRole('link', { name: 'Older' }));
    expect(await screen.findByText('101–120 of 120')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Older' })).toBeDisabled();

    await user.click(screen.getByRole('link', { name: 'Newer' }));
    expect(await screen.findByText('51–100 of 120')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Newer' }));
    expect(await screen.findByText('1–50 of 120')).toBeInTheDocument();
    // The first page has no ?page.
    expect(router.state.location.search).toEqual({});
  });

  test('an account is edited', async () => {
    const api = someAccounts();
    const { user } = start(`/accounts/${String(savings.id)}`, api);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Euro savings' });
    // The form starts with the account as it is.
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Euro savings');
    expect(within(dialog).getByRole('combobox', { name: 'Currency' })).toHaveDisplayValue(
      'EUR – Euro',
    );
    expect(within(dialog).getByRole('radio', { name: 'Own money' })).toBeChecked();
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Holiday savings');
    await user.click(
      within(dialog).getByRole('checkbox', { name: 'Hide from the list of accounts' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'PATCH',
        path: `/api/bank-accounts/${String(savings.id)}`,
        body: {
          name: 'Holiday savings',
          bank_account_group_id: banks.id,
          currency_id: eur.id,
          kind: 'own',
          is_included_in_total: true,
          is_visible: false,
          note: '',
        },
      },
    ]);
    expect(screen.getByRole('heading', { name: 'Holiday savings' })).toBeInTheDocument();
    expect(screen.getByText('Hidden')).toBeInTheDocument();
  });

  test('an account with history cannot be deleted, and the page says why', async () => {
    const api = someAccounts();
    api.data.history[current.id] = [entry({ kind: 'income', id: 1, amount: '10.00' })];
    const { user } = start(`/accounts/${String(current.id)}`, api);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Current account?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Cannot delete bank account that has income transactions',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await closed(dialog);
    expect(screen.getByRole('heading', { name: 'Current account' })).toBeInTheDocument();
    expect(api.changes).toHaveLength(1);
  });

  test('a deleted account is gone from the list it returns to', async () => {
    const api = someAccounts();
    let fetchedAgain = false;
    const { user, router } = start(`/accounts/${String(wallet.id)}`, api);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Wallet?' });
    server.use(
      http.get(`/api/bank-accounts/${String(wallet.id)}`, () => {
        fetchedAgain = true;
        return HttpResponse.json({ detail: 'Bank account not found' }, { status: 404 });
      }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/accounts');
    expect(within(region('Cash')).getByText('No accounts in this group yet.')).toBeInTheDocument();
    await waitFor(() => {
      expect(api.changes).toEqual([
        { method: 'DELETE', path: `/api/bank-accounts/${String(wallet.id)}`, body: undefined },
      ]);
    });
    // Nothing asked for the deleted account after it was gone.
    expect(fetchedAgain).toBe(false);
  });

  test('an address that is no account is a page not found', async () => {
    start('/accounts/savings', someAccounts());

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
