import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import {
  account,
  accountsApi,
  eur,
  group,
  liability,
  liabilityCategory,
} from '@/test/accounts-api';
import { formatMonth, monthOf } from '@/lib/dates';
import { signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

const banks = group(1, 'Banks');
const loans = group(2, 'Loans');
const current = account({ id: 11, name: 'Current account', bank_account_group_id: banks.id });
const mortgageAccount = account({
  id: 21,
  name: 'Mortgage',
  bank_account_group_id: loans.id,
  kind: 'loan',
});
const carAccount = account({
  id: 23,
  name: 'Car loan',
  bank_account_group_id: loans.id,
  kind: 'loan',
  currency_id: eur.id,
});
const homeLoans = liabilityCategory(51, 'Mortgage');

/** This month, and the one before, as the dashboard asks the API for them: in UTC. */
const thisMonth = monthOf();
const [year = 0, month = 1] = thisMonth.split('-').map(Number);
const lastMonth = monthOf(new Date(Date.UTC(year, month - 2, 1)));

function someMoney() {
  return accountsApi({
    groups: [banks, loans],
    accounts: [current, mortgageAccount, carAccount],
    liabilityCategories: [homeLoans],
    liabilities: [
      liability({
        id: 81,
        bank_account_id: mortgageAccount.id,
        liability_category_id: homeLoans.id,
        principal_amount: '300000.00',
        total_borrowed: '300000.00',
        total_repaid: '45000.00',
      }),
      liability({
        id: 82,
        bank_account_id: carAccount.id,
        liability_category_id: homeLoans.id,
        principal_amount: '12000.00',
        total_borrowed: '12000.00',
        total_repaid: '12000.00',
      }),
    ],
    monthly: {
      [lastMonth]: { income: '8000.00', spending: '5100.00', net: '2900.00' },
      [thisMonth]: {
        income: '8200.00',
        spending: '4300.50',
        net: '3899.50',
        borrowed: '1500.00',
      },
    },
    spending: {
      shop: {
        group_by: 'shop',
        groups: [
          { id: 1, name: 'Biedronka', amount: '1200.00' },
          { id: 2, name: 'Orlen', amount: '800.00' },
          { id: 3, name: 'IKEA', amount: '600.00' },
          { id: 4, name: 'Rossmann', amount: '200.00' },
          { id: 5, name: 'Lidl', amount: '150.00' },
          { id: 6, name: 'Żabka', amount: '40.25' },
          { id: 7, name: 'Kiosk', amount: '10.25' },
        ],
        other: '1300.00',
        total: '4300.50',
      },
      tag: {
        group_by: 'tag',
        groups: [{ id: 1, name: 'Holiday', amount: '900.00' }],
        other: '3400.50',
        total: '4300.50',
      },
    },
  });
}

function start(path: string, api: ReturnType<typeof accountsApi>) {
  server.use(signedIn, ...api.handlers);
  return renderApp(path);
}

/** The text of an element with plain spaces (Intl puts no-break ones). */
function text(element: HTMLElement): string {
  return element.textContent.replace(/\s/g, ' ');
}

/** The amounts of a section of the dashboard, by their labels. */
function figures(section: HTMLElement): Record<string, string> {
  return Object.fromEntries(
    within(section)
      .getAllByRole('term')
      .map((term) => {
        const card = term.closest<HTMLElement>('[data-slot="card"]');
        return [term.textContent, card ? text(within(card).getByRole('definition')) : ''];
      }),
  );
}

describe('the dashboard', () => {
  test('a new user is shown where to start', async () => {
    start('/', accountsApi());

    expect(
      await screen.findByRole('heading', { name: 'Start with your accounts' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Net worth' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'This month' })).not.toBeInTheDocument();
  });

  test('this month: what came in and went out, and where it went', async () => {
    start('/', someMoney());

    const section = await screen.findByRole('region', { name: 'This month' });
    expect(
      within(section).getByText(new RegExp(`^${formatMonth(thisMonth, 'long', 'en-US')}, in PLN`)),
    ).toBeInTheDocument();
    expect(figures(section)).toEqual({
      Income: 'PLN 8,200.00',
      Spending: 'PLN 4,300.50',
      Net: 'PLN 3,899.50',
      Borrowed: 'PLN 1,500.00',
    });

    // The five largest shops by name, the rest added up, and the instalments on their own.
    const list = within(section).getByRole('list', { name: 'Spending by shop' });
    expect(within(list).getAllByRole('listitem').map(text)).toEqual([
      'BiedronkaPLN 1,200.00',
      'OrlenPLN 800.00',
      'IKEAPLN 600.00',
      'RossmannPLN 200.00',
      'LidlPLN 150.00',
      'Other shopsPLN 50.50',
      'Loan instalmentsPLN 1,300.00',
    ]);
  });

  test('the spending can be broken down by tag or category instead', async () => {
    const { user, router } = start('/', someMoney());

    await user.selectOptions(await screen.findByLabelText('Group by'), 'Tag');

    const list = await screen.findByRole('list', { name: 'Spending by tag' });
    expect(within(list).getAllByRole('listitem').map(text)).toEqual([
      'HolidayPLN 900.00',
      'UntaggedPLN 3,400.50',
    ]);
    expect(router.state.location.search).toEqual({ spending: 'tag' });

    await user.selectOptions(screen.getByLabelText('Group by'), 'Category');
    expect(await screen.findByText('Nothing spent this month yet.')).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ spending: 'product_category' });

    // By shop is where it starts, and needs nothing in the address.
    await user.selectOptions(screen.getByLabelText('Group by'), 'Shop');
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });

  test('the last 12 months, as a chart and as a table', async () => {
    const { user } = start('/', someMoney());

    const section = await screen.findByRole('region', { name: 'Last 12 months' });
    await user.click(within(section).getByText('Show as a table'));
    const rows = within(section).getAllByRole('row').map(text);
    expect(rows).toHaveLength(13);
    expect(rows[0]).toBe('MonthIncomeSpendingNet');
    expect(rows.slice(-2)).toEqual([
      `${formatMonth(lastMonth, 'long', 'en-US')}PLN 8,000.00PLN 5,100.00PLN 2,900.00`,
      `${formatMonth(thisMonth, 'long', 'en-US')}PLN 8,200.00PLN 4,300.50PLN 3,899.50`,
    ]);
  });

  test('a year without income or spending has no chart', async () => {
    start('/', accountsApi({ groups: [banks], accounts: [current] }));

    const section = await screen.findByRole('region', { name: 'Last 12 months' });
    expect(
      within(section).getByText('No income or spending in the last 12 months yet.'),
    ).toBeInTheDocument();
    expect(within(section).queryByRole('table')).not.toBeInTheDocument();
    // Nor any liabilities to show.
    expect(screen.queryByRole('region', { name: 'Liabilities' })).not.toBeInTheDocument();
  });

  test('the liabilities being repaid, and a way to all of them', async () => {
    const { user } = start('/', someMoney());

    const list = await screen.findByRole('list', { name: 'Liabilities being repaid' });
    // The car loan is repaid.
    expect(within(list).getAllByRole('listitem').map(text)).toEqual([
      'MortgageOwed PLN 255,000.00',
    ]);
    expect(within(list).getByRole('meter', { name: 'Repaid' })).toHaveAttribute(
      'aria-valuenow',
      '15',
    );

    await user.click(screen.getByRole('link', { name: 'All liabilities' }));
    expect(await screen.findByRole('list', { name: 'Repaid' })).toBeInTheDocument();
  });
});
