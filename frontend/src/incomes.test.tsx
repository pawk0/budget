import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test, vi } from 'vitest';

import { account, accountsApi, eur, group, income, incomeCategory, tag } from '@/test/accounts-api';
import { pln, signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

const banks = group(1, 'Banks');
const current = account({ id: 11, name: 'Current account', bank_account_group_id: banks.id });
const savings = account({
  id: 12,
  name: 'Euro savings',
  bank_account_group_id: banks.id,
  currency_id: eur.id,
});
const oldAccount = account({
  id: 13,
  name: 'Old account',
  bank_account_group_id: banks.id,
  is_visible: false,
});

const salary = incomeCategory(21, 'Salary');
const bonus = incomeCategory(22, 'Bonus', salary.id);
const gifts = incomeCategory(23, 'Gifts');

const pay = income({
  id: 31,
  bank_account_id: current.id,
  income_category_id: salary.id,
  amount_in_bank_account_currency: '8000.00',
  income_date: '2026-12-01T09:00:00Z',
  note: 'December pay',
});
const yearly = income({
  id: 32,
  bank_account_id: current.id,
  income_category_id: bonus.id,
  amount_in_bank_account_currency: '2000.00',
  income_date: '2026-12-15T09:00:00Z',
});
/** Paid in PLN into the euro account. */
const birthday = income({
  id: 33,
  bank_account_id: savings.id,
  income_category_id: gifts.id,
  transaction_currency_id: pln.id,
  amount_in_transaction_currency: '425.00',
  amount_in_bank_account_currency: '100.00',
  income_date: '2026-11-20T12:00:00Z',
});

/** Three incomes into two accounts, in three categories. */
function someIncomes() {
  return accountsApi({
    groups: [banks],
    accounts: [current, savings, oldAccount],
    incomeCategories: [salary, bonus, gifts],
    incomes: [yearly, pay, birthday],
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

async function openNewIncome(user: ReturnType<typeof renderApp>['user']) {
  await user.click(await screen.findByRole('button', { name: 'New income' }));
  return screen.findByRole('dialog', { name: 'New income' });
}

describe('the list of incomes', () => {
  test('the main navigation leads to the incomes, newest first', async () => {
    const { user } = start('/', someIncomes());

    await user.click(await screen.findByRole('link', { name: 'Incomes' }));

    expect(await screen.findByRole('heading', { name: 'Incomes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Incomes' })).toHaveAttribute('aria-current', 'page');
    expect(rows()).toEqual([
      'DateCategoryAccountAmountActions',
      'Dec 15, 2026Salary › BonusCurrent accountPLN 2,000.00',
      'Dec 1, 2026SalaryDecember payCurrent accountPLN 8,000.00',
      // Credited in the account's currency, and paid in another.
      'Nov 20, 2026GiftsEuro savings€100.00PLN 425.00',
    ]);
  });

  test('without an account there is nothing to record an income into', async () => {
    start('/incomes', accountsApi());

    expect(await screen.findByRole('heading', { name: 'No accounts yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add an account' })).toHaveAttribute(
      'href',
      '/accounts',
    );
    expect(screen.queryByRole('button', { name: 'New income' })).not.toBeInTheDocument();
  });

  test('filters by account, by category with those below it, and by days', async () => {
    const { user, router } = start('/incomes', someIncomes());
    const filters = await screen.findByRole('search', { name: 'Filters' });

    // Hidden accounts have incomes too, so the filter offers them.
    const accountFilter = within(filters).getByLabelText('Account');
    expect(
      within(accountFilter).getByRole('option', { name: 'Old account (hidden)' }),
    ).toBeInTheDocument();
    await user.selectOptions(accountFilter, 'Current account');
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(router.state.location.search).toEqual({ account: current.id });

    await user.selectOptions(within(filters).getByLabelText('Category'), 'Salary › Bonus');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toContain('Dec 15, 2026');

    await user.click(within(filters).getByRole('link', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(rows()).toHaveLength(4);
    });
    expect(router.state.location.search).toEqual({});

    await user.type(within(filters).getByLabelText('From date'), '2026-12-01');
    await user.type(within(filters).getByLabelText('To date'), '2026-12-10');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toContain('Dec 1, 2026');
    expect(router.state.location.search).toEqual({ from: '2026-12-01', to: '2026-12-10' });

    await user.selectOptions(within(filters).getByLabelText('Category'), 'Gifts');
    expect(await screen.findByText('No incomes match these filters.')).toBeInTheDocument();
  });

  test('a date range given backwards is taken the right way round', async () => {
    const { router } = start('/incomes?from=%222026-12-10%22&to=%222026-12-01%22', someIncomes());

    expect(await screen.findByText('December pay')).toBeInTheDocument();
    expect(rows()).toHaveLength(2);
    expect(router.state.location.search).toEqual({ from: '2026-12-01', to: '2026-12-10' });
  });

  test('pages through many incomes, back to the first when a filter changes', async () => {
    const many = Array.from({ length: 51 }, (_, index) =>
      income({
        id: 1000 + index,
        bank_account_id: current.id,
        income_category_id: salary.id,
        amount_in_bank_account_currency: `${String(index + 1)}.00`,
      }),
    );
    const { user, router } = start(
      '/incomes',
      accountsApi({
        groups: [banks],
        accounts: [current],
        incomeCategories: [salary],
        incomes: many,
      }),
    );

    const pages = await screen.findByRole('navigation', { name: 'Pages of incomes' });
    expect(pages).toHaveTextContent('1–50 of 51');
    await user.click(within(pages).getByRole('link', { name: 'Older' }));

    expect(await screen.findByText('51–51 of 51')).toBeInTheDocument();
    expect(rows()).toEqual([
      'DateCategoryAccountAmountActions',
      expect.stringContaining('PLN 51.00'),
    ]);
    expect(router.state.location.search).toEqual({ page: 2 });

    await user.selectOptions(screen.getByLabelText('Account'), 'Current account');
    expect(await screen.findByText('1–50 of 51')).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ account: current.id });
  });

  test('a page past the end links back to the newest incomes', async () => {
    const { user } = start('/incomes?page=3', someIncomes());

    await user.click(await screen.findByRole('link', { name: 'Go to the newest incomes' }));

    expect(await screen.findByText('December pay')).toBeInTheDocument();
  });
});

describe('recording an income', () => {
  test('a first income starts its category, on today by default', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 19, 10, 0));
    const api = accountsApi({ groups: [banks], accounts: [current] });
    const { user } = start('/incomes', api);

    expect(await screen.findByRole('heading', { name: 'No incomes yet' })).toBeInTheDocument();
    const dialog = await openNewIncome(user);
    // No category to choose from yet: the income names its first one.
    expect(within(dialog).queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-12-19');
    await user.type(within(dialog).getByRole('textbox', { name: 'Category' }), 'Salary');
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '1 234,5');
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }));

    await closed(dialog);
    vi.useRealTimers();
    expect(api.changes).toEqual([
      { method: 'POST', path: '/api/income-categories', body: { name: 'Salary' } },
      {
        method: 'POST',
        path: '/api/incomes',
        body: {
          bank_account_id: current.id,
          income_category_id: 100,
          transaction_currency_id: pln.id,
          amount_in_bank_account_currency: '1234.50',
          amount_in_transaction_currency: '1234.50',
          income_date: '2026-12-19T00:00:00Z',
          note: '',
          tag_ids: [],
        },
      },
    ]);
    expect(rows()).toEqual([
      'DateCategoryAccountAmountActions',
      'Dec 19, 2026SalaryCurrent accountPLN 1,234.50',
    ]);
  });

  test('an income paid in another currency has the amount in each', async () => {
    const api = someIncomes();
    const { user } = start('/incomes', api);

    const dialog = await openNewIncome(user);
    // Hidden accounts are not offered for new incomes.
    expect(within(dialog).queryByRole('option', { name: /Old account/ })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Account')).toHaveDisplayValue('Current account');
    expect(within(dialog).getByLabelText('Category')).toHaveDisplayValue('Gifts');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Salary › Bonus');
    await user.clear(within(dialog).getByLabelText('Date'));
    await user.type(within(dialog).getByLabelText('Date'), '2026-12-18');
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '425');
    await user.selectOptions(within(dialog).getByLabelText('Paid in'), 'EUR – Euro');
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }));

    // The amount paid in euros is asked for now.
    const paid = within(dialog).getByLabelText('Amount in EUR');
    expect(paid).toHaveAccessibleDescription('What the payer paid. Required');
    await user.type(paid, '100');
    await user.type(within(dialog).getByLabelText('Note'), 'Bonus from abroad');
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/incomes',
        body: {
          bank_account_id: current.id,
          income_category_id: bonus.id,
          transaction_currency_id: eur.id,
          amount_in_bank_account_currency: '425.00',
          amount_in_transaction_currency: '100.00',
          income_date: '2026-12-18T00:00:00Z',
          note: 'Bonus from abroad',
          tag_ids: [],
        },
      },
    ]);
    expect(rows()[1]).toBe(
      'Dec 18, 2026Salary › BonusBonus from abroadCurrent accountPLN 425.00€100.00',
    );
  });

  test("choosing an account in the currency it was paid in makes that the account's", async () => {
    const api = someIncomes();
    const { user } = start('/incomes', api);

    const dialog = await openNewIncome(user);
    await user.selectOptions(within(dialog).getByLabelText('Paid in'), 'EUR – Euro');
    await user.selectOptions(within(dialog).getByLabelText('Account'), 'Euro savings');

    expect(within(dialog).getByLabelText('Paid in')).toHaveDisplayValue(
      "EUR – the account's currency",
    );
    expect(within(dialog).queryByLabelText('Amount in PLN')).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Amount in EUR')).toHaveAccessibleDescription(
      'What the account was credited.',
    );
  });

  test('says what is wrong with an amount', async () => {
    const api = someIncomes();
    const { user } = start('/incomes', api);

    const dialog = await openNewIncome(user);
    const amount = within(dialog).getByLabelText('Amount in PLN');
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }));
    expect(amount).toHaveAccessibleDescription('What the account was credited. Required');

    for (const [typed, problem] of [
      ['12,3,4', 'Enter an amount such as 1234.50'],
      ['1.234', 'At most 2 digits after the decimal point'],
      ['0', 'Must be more than zero'],
    ] as const) {
      await user.clear(amount);
      await user.type(amount, typed);
      await waitFor(() => {
        expect(amount).toHaveAccessibleDescription(`What the account was credited. ${problem}`);
      });
    }
    expect(api.changes).toEqual([]);
  });

  test('a new category stays chosen when the income is refused, so it is not made twice', async () => {
    const api = someIncomes();
    const { user } = start('/incomes', api);
    // After the API's own handlers, so that it answers first.
    server.use(
      http.post(
        '/api/incomes',
        () => HttpResponse.json({ detail: 'Invalid bank account' }, { status: 400 }),
        { once: true },
      ),
    );

    const dialog = await openNewIncome(user);
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'New category…');
    await user.type(within(dialog).getByLabelText('New category'), 'Interest');
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '12.34');
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Invalid bank account');
    expect(within(dialog).getByLabelText('Category')).toHaveDisplayValue('Interest');
    expect(within(dialog).queryByLabelText('New category')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Add income' }));

    await closed(dialog);
    expect(api.changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /api/income-categories',
      'POST /api/incomes',
    ]);
    expect(await screen.findByRole('cell', { name: 'Interest' })).toBeInTheDocument();
  });
});

describe('changing an income', () => {
  test('an edit keeps the time of day unless the day changes', async () => {
    const api = someIncomes();
    const { user } = start('/incomes', api);

    await user.click(
      await screen.findByRole('button', { name: 'Edit Salary income of Dec 1, 2026' }),
    );
    let dialog = await screen.findByRole('dialog', { name: 'Edit income' });
    expect(within(dialog).getByLabelText('Account')).toHaveDisplayValue('Current account');
    expect(within(dialog).getByLabelText('Category')).toHaveDisplayValue('Salary');
    expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-12-01');
    expect(within(dialog).getByLabelText('Note')).toHaveValue('December pay');
    await user.clear(within(dialog).getByLabelText('Amount in PLN'));
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '8100');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(await screen.findByText('PLN 8,100.00')).toBeInTheDocument();
    expect(api.changes[0]).toEqual({
      method: 'PATCH',
      path: `/api/incomes/${String(pay.id)}`,
      body: {
        bank_account_id: current.id,
        income_category_id: salary.id,
        transaction_currency_id: pln.id,
        amount_in_bank_account_currency: '8100.00',
        amount_in_transaction_currency: '8100.00',
        income_date: pay.income_date,
        note: 'December pay',
        tag_ids: [],
      },
    });

    await user.click(screen.getByRole('button', { name: 'Edit Salary income of Dec 1, 2026' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit income' });
    await user.clear(within(dialog).getByLabelText('Date'));
    await user.type(within(dialog).getByLabelText('Date'), '2026-12-02');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(api.changes[1]?.body).toMatchObject({ income_date: '2026-12-02T00:00:00Z' });
  });

  test('an income paid in another currency is edited in both', async () => {
    const api = someIncomes();
    const { user } = start('/incomes', api);

    await user.click(
      await screen.findByRole('button', { name: 'Edit Gifts income of Nov 20, 2026' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit income' });
    expect(within(dialog).getByLabelText('Amount in EUR')).toHaveValue('100.00');
    expect(within(dialog).getByLabelText('Paid in')).toHaveDisplayValue('PLN – Polski Złoty');
    expect(within(dialog).getByLabelText('Amount in PLN')).toHaveValue('425.00');
  });

  test('an income in a hidden account can still be edited there', async () => {
    const api = accountsApi({
      groups: [banks],
      accounts: [current, oldAccount],
      incomeCategories: [salary],
      incomes: [{ ...pay, bank_account_id: oldAccount.id }],
    });
    const { user } = start('/incomes', api);

    await user.click(
      await screen.findByRole('button', { name: 'Edit Salary income of Dec 1, 2026' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit income' });

    expect(within(dialog).getByLabelText('Account')).toHaveDisplayValue('Old account (hidden)');
  });

  test('a deleted income leaves the list', async () => {
    const api = someIncomes();
    const { user } = start('/incomes', api);

    await user.click(
      await screen.findByRole('button', { name: 'Delete Salary income of Dec 1, 2026' }),
    );
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Delete the Salary income of Dec 1, 2026?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));

    await closed(confirm);
    expect(screen.queryByText('December pay')).not.toBeInTheDocument();
    expect(api.changes).toEqual([
      { method: 'DELETE', path: `/api/incomes/${String(pay.id)}`, body: undefined },
    ]);
  });
});

describe('tags of incomes', () => {
  const work = tag(51, 'Work');
  const side = tag(52, 'Side job');

  function taggedIncomes() {
    return accountsApi({
      groups: [banks],
      accounts: [current, savings],
      incomeCategories: [salary, bonus, gifts],
      incomes: [yearly, { ...pay, tag_ids: [work.id] }, birthday],
      tags: [work, side],
    });
  }

  test('are shown in the list, which filters by one', async () => {
    const { user, router } = start('/incomes', taggedIncomes());

    expect(await screen.findByRole('list', { name: 'Tags' })).toHaveTextContent('Work');
    const filters = screen.getByRole('search', { name: 'Filters' });
    await user.selectOptions(within(filters).getByLabelText('Tag'), 'Work');

    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toBe('Dec 1, 2026SalaryDecember payWorkCurrent accountPLN 8,000.00');
    expect(router.state.location.search).toEqual({ tag: work.id });
  });

  test('without any, the list offers no tag filter', async () => {
    start('/incomes', someIncomes());

    const filters = await screen.findByRole('search', { name: 'Filters' });
    expect(within(filters).queryByLabelText('Tag')).not.toBeInTheDocument();
  });

  test('a new income takes tags of the user and new ones, which are created first', async () => {
    const api = taggedIncomes();
    const { user } = start('/incomes', api);

    const dialog = await openNewIncome(user);
    await user.click(within(dialog).getByRole('checkbox', { name: 'Side job' }));
    await user.type(within(dialog).getByLabelText('New tag'), 'Freelance{Enter}');
    expect(within(dialog).getByRole('checkbox', { name: 'Freelance (new)' })).toBeChecked();
    await user.type(within(dialog).getByLabelText('Amount in PLN'), '300');
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }));

    await closed(dialog);
    expect(api.changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /api/tags',
      'POST /api/incomes',
    ]);
    expect(api.changes[0]?.body).toEqual({ name: 'Freelance' });
    expect(api.changes[1]?.body).toMatchObject({ tag_ids: [side.id, 100] });
  });

  test('an edit replaces the tags', async () => {
    const api = taggedIncomes();
    const { user } = start('/incomes', api);

    await user.click(
      await screen.findByRole('button', { name: 'Edit Salary income of Dec 1, 2026' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit income' });
    expect(within(dialog).getByRole('checkbox', { name: 'Work' })).toBeChecked();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Work' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Side job' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await closed(dialog);
    expect(api.changes[0]?.body).toMatchObject({ tag_ids: [side.id] });
    expect(await screen.findByRole('list', { name: 'Tags' })).toHaveTextContent('Side job');
  });
});
