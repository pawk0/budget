import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, onTestFinished, test, vi } from 'vitest';

import {
  account,
  accountsApi,
  eur,
  expense,
  group,
  product,
  productCategory,
  shop,
  tag,
} from '@/test/accounts-api';
import { pln, signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

const banks = group(1, 'Banks');
const current = account({ id: 11, name: 'Current account', bank_account_group_id: banks.id });
const card = account({
  id: 12,
  name: 'Euro card',
  bank_account_group_id: banks.id,
  currency_id: eur.id,
});
const cash = account({ id: 13, name: 'Cash', bank_account_group_id: banks.id });
const oldAccount = account({
  id: 14,
  name: 'Old account',
  bank_account_group_id: banks.id,
  is_visible: false,
});

const lidl = shop(21, 'Lidl');
const zabka = shop(22, 'Żabka');

const food = productCategory(31, 'Food');
const dairy = productCategory(32, 'Dairy', food.id);
const household = productCategory(33, 'Household');

const bread = product({ id: 41, name: 'Bread', product_category_id: food.id });
const milk = product({
  id: 42,
  name: 'Milk',
  product_category_id: dairy.id,
  package_size: '1.5000',
  unit: 'L',
  barcode: '5901234123457',
});
const soap = product({ id: 43, name: 'Soap', product_category_id: household.id });

const holiday = tag(51, 'Holiday');

const groceries = expense(61, {
  shop_id: lidl.id,
  expense_date: '2026-12-15T10:00:00Z',
  note: 'Weekly shopping',
  tag_ids: [holiday.id],
  items: [
    { product_id: bread.id, quantity: '2.0000', unit_price: '4.50' },
    { product_id: milk.id, quantity: '1.0000', unit_price: '3.99' },
  ],
  payment_splits: [
    {
      bank_account_id: current.id,
      amount_in_transaction_currency: '12.99',
      amount_in_bank_account_currency: '12.99',
    },
  ],
});
/** Paid in part from the euro card, and for less than its items. */
const cleaning = expense(62, {
  shop_id: zabka.id,
  expense_date: '2026-12-10T10:00:00Z',
  items: [{ product_id: soap.id, quantity: '1.0000', unit_price: '20.00' }],
  payment_splits: [
    {
      bank_account_id: current.id,
      amount_in_transaction_currency: '10.00',
      amount_in_bank_account_currency: '10.00',
    },
    {
      bank_account_id: card.id,
      amount_in_transaction_currency: '8.50',
      amount_in_bank_account_currency: '2.00',
    },
  ],
});
/** Without items: only what was paid. */
const snack = expense(63, {
  shop_id: zabka.id,
  expense_date: '2026-12-01T10:00:00Z',
  payment_splits: [
    {
      bank_account_id: cash.id,
      amount_in_transaction_currency: '5.00',
      amount_in_bank_account_currency: '5.00',
    },
  ],
});

/** Three expenses at two shops, paid from three accounts. */
function someExpenses() {
  return accountsApi({
    groups: [banks],
    accounts: [current, card, cash, oldAccount],
    shops: [lidl, zabka],
    productCategories: [food, dairy, household],
    products: [bread, milk, soap],
    tags: [holiday],
    expenses: [groceries, cleaning, snack],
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

async function openNewExpense(user: ReturnType<typeof renderApp>['user']) {
  await user.click(await screen.findByRole('button', { name: 'New expense' }));
  return screen.findByRole('dialog', { name: 'New expense' });
}

function item(dialog: HTMLElement, number: number) {
  return within(within(dialog).getByRole('group', { name: `Item ${String(number)}` }));
}

function payment(dialog: HTMLElement, number: number) {
  return within(within(dialog).getByRole('group', { name: `Payment ${String(number)}` }));
}

/** The suggestions of the combobox that has the focus. */
async function suggestions(): Promise<string[]> {
  const list = await screen.findByRole('listbox', { name: 'Suggestions' });
  return within(list)
    .getAllByRole('option')
    .map((option) => option.textContent);
}

/** The paths and queries of the API's searches for suggestions. */
function searches(requests: string[], path: string): string[] {
  return requests.filter((url) => url.startsWith(path) && url.includes('q='));
}

describe('the list of expenses', () => {
  test('the main navigation leads to the expenses, newest first', async () => {
    const { user } = start('/', someExpenses());

    await user.click(await screen.findByRole('link', { name: 'Expenses' }));

    expect(await screen.findByRole('heading', { name: 'Expenses' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Expenses' })).toHaveAttribute('aria-current', 'page');
    expect(rows()).toEqual([
      'DateShopPaid fromAmountActions',
      'Dec 15, 2026Lidl2 itemsWeekly shoppingHolidayCurrent accountPLN 12.99',
      // Each account's part, the euro card's in euros; less than the items came to.
      'Dec 10, 2026Żabka1 itemCurrent account PLN 10.00Euro card €2.00PLN 18.50Items PLN 20.00',
      'Dec 1, 2026ŻabkaCashPLN 5.00',
    ]);
  });

  test('without an account there is nothing to pay an expense from', async () => {
    start('/expenses', accountsApi());

    expect(await screen.findByRole('heading', { name: 'No accounts yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add an account' })).toHaveAttribute(
      'href',
      '/accounts',
    );
    expect(screen.queryByRole('button', { name: 'New expense' })).not.toBeInTheDocument();
  });

  test('with an account but no expenses, says what to record', async () => {
    start('/expenses', accountsApi({ groups: [banks], accounts: [current] }));

    expect(await screen.findByRole('heading', { name: 'No expenses yet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New expense' })).toBeInTheDocument();
  });

  test('filters by account, shop, product category with those below it, tag, and days', async () => {
    const { user, router } = start('/expenses', someExpenses());
    const filters = await screen.findByRole('search', { name: 'Filters' });

    await user.selectOptions(within(filters).getByLabelText('Account'), 'Current account');
    await waitFor(() => {
      expect(rows()).toHaveLength(3);
    });
    expect(router.state.location.search).toEqual({ account: current.id });

    await user.selectOptions(within(filters).getByLabelText('Shop'), 'Żabka');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toContain('Dec 10, 2026');

    await user.click(within(filters).getByRole('link', { name: 'Clear filters' }));
    // Milk is in Dairy, below Food.
    await user.selectOptions(within(filters).getByLabelText('Product category'), 'Food');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toContain('Lidl');
    await user.selectOptions(within(filters).getByLabelText('Product category'), 'Food › Dairy');
    expect(router.state.location.search).toEqual({ category: dairy.id });
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });

    await user.click(within(filters).getByRole('link', { name: 'Clear filters' }));
    await user.selectOptions(within(filters).getByLabelText('Tag'), 'Holiday');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toContain('Weekly shopping');
    expect(router.state.location.search).toEqual({ tag: holiday.id });

    await user.click(within(filters).getByRole('link', { name: 'Clear filters' }));
    await user.type(within(filters).getByLabelText('From date'), '2026-12-02');
    await user.type(within(filters).getByLabelText('To date'), '2026-12-12');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(rows()[1]).toContain('Dec 10, 2026');

    await user.selectOptions(within(filters).getByLabelText('Shop'), 'Lidl');
    expect(await screen.findByText('No expenses match these filters.')).toBeInTheDocument();
  });

  test('a page past the end links back to the newest expenses', async () => {
    const { user } = start('/expenses?page=3', someExpenses());

    await user.click(await screen.findByRole('link', { name: 'Go to the newest expenses' }));

    expect(await screen.findByText('Weekly shopping')).toBeInTheDocument();
  });
});

describe('recording an expense', () => {
  test('a first expense names its shop, product, category and tag, which are created first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 19, 10, 0));
    const api = accountsApi({ groups: [banks], accounts: [current] });
    const { user } = start('/expenses', api);

    const dialog = await openNewExpense(user);
    expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-12-19');
    expect(within(dialog).getByLabelText('Currency')).toHaveDisplayValue('PLN – Polski Złoty');

    const shopField = within(dialog).getByRole('combobox', { name: 'Shop' });
    await user.type(shopField, 'Lidl');
    // Nothing of that name yet: the only suggestion is a new shop.
    expect(await screen.findByRole('option', { name: 'New shop “Lidl”' })).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(shopField).toHaveAccessibleDescription('A new shop, added with the expense.');

    const first = item(dialog, 1);
    await user.type(first.getByRole('combobox', { name: 'Product' }), 'Bread');
    await user.keyboard('{Escape}');
    expect(first.getByRole('combobox', { name: 'Product' })).toHaveAccessibleDescription(
      'A new product, added with the expense.',
    );
    // No category to choose from yet: the product names its first one.
    expect(first.queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument();
    await user.type(first.getByRole('textbox', { name: 'Category' }), 'Food');
    await user.clear(first.getByLabelText('Quantity'));
    await user.type(first.getByLabelText('Quantity'), '2');
    await user.type(first.getByLabelText('Unit price in PLN'), '4,5');
    expect(first.getByRole('status', { name: 'Total of item 1' })).toHaveTextContent('PLN 9.00');

    // The only account pays what the items come to.
    expect(payment(dialog, 1).getByLabelText('Amount in PLN')).toHaveValue('9.00');
    expect(within(dialog).getByText('Items come to PLN 9.00, payments to PLN 9.00.')).toBeVisible();

    await user.type(within(dialog).getByLabelText('New tag'), 'Groceries{Enter}');
    expect(within(dialog).getByRole('checkbox', { name: 'Groceries (new)' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));

    await closed(dialog);
    vi.useRealTimers();
    expect(api.changes).toEqual([
      { method: 'POST', path: '/api/shops', body: { name: 'Lidl' } },
      { method: 'POST', path: '/api/product-categories', body: { name: 'Food' } },
      {
        method: 'POST',
        path: '/api/products',
        body: {
          name: 'Bread',
          barcode: null,
          product_category_id: 101,
          package_size: '1',
          unit: 'pcs',
        },
      },
      { method: 'POST', path: '/api/tags', body: { name: 'Groceries' } },
      {
        method: 'POST',
        path: '/api/expenses',
        body: {
          shop_id: 100,
          transaction_currency_id: pln.id,
          expense_date: '2026-12-19T00:00:00Z',
          note: '',
          tag_ids: [103],
          items: [{ product_id: 102, quantity: '2', unit_price: '4.50' }],
          payment_splits: [
            {
              bank_account_id: current.id,
              amount_in_transaction_currency: '9.00',
              amount_in_bank_account_currency: '9.00',
            },
          ],
        },
      },
    ]);
    expect(rows()).toEqual([
      'DateShopPaid fromAmountActions',
      'Dec 19, 2026Lidl1 itemGroceriesCurrent accountPLN 9.00',
    ]);
  });

  test('suggests the shops and products that match what is typed, to choose by keyboard or mouse', async () => {
    const api = someExpenses();
    const requests: string[] = [];
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url);
      requests.push(`${url.pathname}${url.search}`);
    });
    onTestFinished(() => {
      server.events.removeAllListeners('request:start');
    });
    const { user } = start('/expenses', api);

    const dialog = await openNewExpense(user);
    const shopField = within(dialog).getByRole('combobox', { name: 'Shop' });
    // The first suggestions, by name, then those that match what was typed, in any case.
    await user.click(shopField);
    expect(await suggestions()).toEqual(['Lidl', 'Żabka']);
    await user.type(shopField, 'żab');
    await waitFor(async () => {
      expect(await suggestions()).toEqual(['Żabka', 'New shop “żab”']);
    });
    // The first is the one Enter chooses; the arrow keys move to the others and back.
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(shopField).toHaveValue('Żabka');
    expect(shopField).toHaveAccessibleDescription(
      'Type to find one of your shops, or to name a new one.',
    );
    // Once the user paused: one search, not one per letter.
    expect(searches(requests, '/api/shops')).toEqual(['/api/shops?q=%C5%BCab&limit=8']);

    const first = item(dialog, 1);
    const productField = first.getByRole('combobox', { name: 'Product' });
    // By barcode too.
    await user.type(productField, '590123');
    await waitFor(async () => {
      expect(await suggestions()).toEqual(['Milk, 1.5 L', 'New product “590123”']);
    });
    await user.click(screen.getByRole('option', { name: 'Milk, 1.5 L' }));
    expect(productField).toHaveValue('Milk, 1.5 L');
    expect(first.queryByLabelText('Package size')).not.toBeInTheDocument();
    await user.type(first.getByLabelText('Unit price in PLN'), '3.99');

    // The same product again is refused: its item's quantity says how many.
    await user.click(within(dialog).getByRole('button', { name: 'Add item' }));
    await user.type(item(dialog, 2).getByRole('combobox', { name: 'Product' }), 'mi');
    await user.click(await screen.findByRole('option', { name: 'Milk, 1.5 L' }));
    await user.type(item(dialog, 2).getByLabelText('Unit price in PLN'), '3.99');
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));
    expect(
      await item(dialog, 2).findByText('Already in another item: change its quantity there'),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Remove item 2' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));
    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/expenses',
        body: expect.objectContaining({
          shop_id: zabka.id,
          items: [{ product_id: milk.id, quantity: '1', unit_price: '3.99' }],
        }) as unknown,
      },
    ]);
  });

  test('a shop typed in full without choosing it is the one the user has', async () => {
    const api = someExpenses();
    const { user } = start('/expenses', api);

    const dialog = await openNewExpense(user);
    await user.type(within(dialog).getByRole('combobox', { name: 'Shop' }), 'lidl');
    await user.click(within(dialog).getByRole('button', { name: 'Remove item 1' }));
    await user.type(payment(dialog, 1).getByLabelText('Amount in PLN'), '15');
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));

    await closed(dialog);
    expect(api.changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /api/expenses',
    ]);
    expect(api.changes[0]?.body).toMatchObject({ shop_id: lidl.id, items: [] });
  });

  test('paid from several accounts, one in another currency', async () => {
    const api = someExpenses();
    const { user } = start('/expenses', api);

    const dialog = await openNewExpense(user);
    await user.type(within(dialog).getByRole('combobox', { name: 'Shop' }), 'Lidl');
    await user.click(await screen.findByRole('option', { name: 'Lidl' }));
    await user.type(item(dialog, 1).getByRole('combobox', { name: 'Product' }), 'Soap');
    await user.click(await screen.findByRole('option', { name: 'Soap, pcs' }));
    await user.type(item(dialog, 1).getByLabelText('Unit price in PLN'), '30');

    // Hidden accounts are not offered for new expenses.
    expect(within(dialog).queryByRole('option', { name: /Old account/ })).not.toBeInTheDocument();
    expect(payment(dialog, 1).getByLabelText('Account')).toHaveDisplayValue('Cash');
    // Another account pays a part: the first one not paying yet.
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }));
    expect(payment(dialog, 2).getByLabelText('Account')).toHaveDisplayValue('Current account');
    await user.selectOptions(payment(dialog, 2).getByLabelText('Account'), 'Cash');
    await user.clear(payment(dialog, 1).getByLabelText('Amount in PLN'));
    await user.type(payment(dialog, 1).getByLabelText('Amount in PLN'), '20');
    await user.type(payment(dialog, 2).getByLabelText('Amount in PLN'), '8.50');
    expect(
      within(dialog).getByText(
        'The payments are PLN 1.50 less than the items: check both against the receipt.',
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));
    expect(
      await payment(dialog, 2).findByText('This account already pays a part'),
    ).toBeInTheDocument();

    await user.selectOptions(payment(dialog, 2).getByLabelText('Account'), 'Euro card');
    await user.clear(payment(dialog, 2).getByLabelText('Amount in PLN'));
    await user.type(payment(dialog, 2).getByLabelText('Amount in PLN'), '10');
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));
    // What the card was charged in euros is asked for now.
    const charged = payment(dialog, 2).getByLabelText('Charged in EUR');
    expect(charged).toHaveAccessibleDescription('Required');
    await user.type(charged, '2.35');
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));

    await closed(dialog);
    expect(api.changes[0]?.body).toMatchObject({
      payment_splits: [
        {
          bank_account_id: cash.id,
          amount_in_transaction_currency: '20.00',
          amount_in_bank_account_currency: '20.00',
        },
        {
          bank_account_id: card.id,
          amount_in_transaction_currency: '10.00',
          amount_in_bank_account_currency: '2.35',
        },
      ],
    });
  });

  test('says what is wrong with a quantity, a price and a new product', async () => {
    const api = someExpenses();
    const { user } = start('/expenses', api);

    const dialog = await openNewExpense(user);
    const first = item(dialog, 1);
    await user.type(first.getByRole('combobox', { name: 'Product' }), 'Tea');
    await user.keyboard('{Escape}');
    await user.clear(first.getByLabelText('Unit', { exact: true }));
    await user.selectOptions(first.getByLabelText('Category'), 'New category…');
    await user.clear(first.getByLabelText('Quantity'));
    await user.type(first.getByLabelText('Quantity'), '0,12345');
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));

    expect(within(dialog).getByRole('combobox', { name: 'Shop' })).toHaveAccessibleDescription(
      'Type to find one of your shops, or to name a new one. At least 3 characters',
    );
    expect(first.getByLabelText('Quantity')).toHaveAccessibleDescription(
      'At most 4 digits after the decimal point',
    );
    expect(first.getByLabelText('Unit price in PLN')).toHaveAccessibleDescription('Required');
    expect(first.getByRole('combobox', { name: 'Product' })).toHaveAccessibleDescription(
      'A new product, added with the expense.',
    );
    expect(first.getByLabelText('New category')).toHaveAccessibleDescription(
      'At least 3 characters',
    );
    expect(first.getByLabelText('Unit', { exact: true })).toHaveAccessibleDescription('Required');
    expect(first.getByRole('status', { name: 'Total of item 1' })).toHaveTextContent('–');
    expect(api.changes).toEqual([]);
  });

  test('what was created stays chosen when the expense is refused, so it is not made twice', async () => {
    const api = someExpenses();
    const { user } = start('/expenses', api);
    // After the API's own handlers, so that it answers first.
    server.use(
      http.post(
        '/api/expenses',
        () => HttpResponse.json({ detail: 'Invalid bank account' }, { status: 400 }),
        { once: true },
      ),
    );

    const dialog = await openNewExpense(user);
    await user.type(within(dialog).getByRole('combobox', { name: 'Shop' }), 'Corner shop');
    const first = item(dialog, 1);
    await user.type(first.getByRole('combobox', { name: 'Product' }), 'Tea');
    await user.keyboard('{Escape}');
    await user.selectOptions(first.getByLabelText('Category'), 'New category…');
    await user.type(first.getByLabelText('New category'), 'Drinks');
    await user.type(first.getByLabelText('Unit price in PLN'), '12');
    // A tag typed by the name of one the user has is that one.
    await user.type(within(dialog).getByLabelText('New tag'), 'holiday');
    await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));
    expect(within(dialog).getByRole('checkbox', { name: 'Holiday' })).toBeChecked();
    await user.type(within(dialog).getByLabelText('New tag'), 'Tea time{Enter}');
    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Invalid bank account');
    expect(first.getByRole('combobox', { name: 'Product' })).toHaveValue('Tea, pcs');
    expect(first.queryByLabelText('Category')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Tea time' })).toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));

    await closed(dialog);
    expect(api.changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /api/shops',
      'POST /api/product-categories',
      'POST /api/products',
      'POST /api/tags',
      // The first, refused, was answered before the API could keep it.
      'POST /api/expenses',
    ]);
    expect(api.changes.at(-1)?.body).toMatchObject({ tag_ids: [holiday.id, 103] });
    expect(await screen.findByRole('cell', { name: /Corner shop/ })).toBeInTheDocument();
  });
});

describe('changing an expense', () => {
  test('the form shows the expense, and saves it whole, keeping the time of day', async () => {
    const api = someExpenses();
    const { user } = start('/expenses', api);

    await user.click(
      await screen.findByRole('button', { name: 'Edit Lidl expense of Dec 15, 2026' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' });
    expect(await within(dialog).findByRole('combobox', { name: 'Shop' })).toHaveValue('Lidl');
    expect(item(dialog, 1).getByRole('combobox', { name: 'Product' })).toHaveValue('Bread, pcs');
    expect(item(dialog, 1).getByLabelText('Quantity')).toHaveValue('2');
    expect(item(dialog, 2).getByRole('combobox', { name: 'Product' })).toHaveValue('Milk, 1.5 L');
    expect(within(dialog).getByRole('checkbox', { name: 'Holiday' })).toBeChecked();
    expect(within(dialog).getByLabelText('Note')).toHaveValue('Weekly shopping');

    // The payment came to what the items did, and goes on doing so.
    await user.click(within(dialog).getByRole('button', { name: 'Remove item 1' }));
    expect(payment(dialog, 1).getByLabelText('Amount in PLN')).toHaveValue('3.99');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Holiday' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(api.changes).toEqual([
      {
        method: 'PATCH',
        path: `/api/expenses/${String(groceries.id)}`,
        body: {
          shop_id: lidl.id,
          transaction_currency_id: pln.id,
          expense_date: groceries.expense_date,
          note: 'Weekly shopping',
          tag_ids: [],
          items: [{ product_id: milk.id, quantity: '1', unit_price: '3.99' }],
          payment_splits: [
            {
              bank_account_id: current.id,
              amount_in_transaction_currency: '3.99',
              amount_in_bank_account_currency: '3.99',
            },
          ],
        },
      },
    ]);
    expect(rows()[1]).toBe('Dec 15, 2026Lidl1 itemWeekly shoppingCurrent accountPLN 3.99');
  });

  test('payments that did not come to the items stay as they were', async () => {
    const api = someExpenses();
    const { user } = start('/expenses', api);

    await user.click(
      await screen.findByRole('button', { name: 'Edit Żabka expense of Dec 10, 2026' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' });
    await within(dialog).findByRole('group', { name: 'Payment 2' });
    expect(payment(dialog, 2).getByLabelText('Charged in EUR')).toHaveValue('2.00');
    await user.click(within(dialog).getByRole('button', { name: 'Remove payment 2' }));
    await user.clear(item(dialog, 1).getByLabelText('Unit price in PLN'));
    await user.type(item(dialog, 1).getByLabelText('Unit price in PLN'), '12');

    expect(payment(dialog, 1).getByLabelText('Amount in PLN')).toHaveValue('10.00');
    expect(
      within(dialog).getByText(
        'The payments are PLN 2.00 less than the items: check both against the receipt.',
      ),
    ).toBeVisible();
  });

  test('a deleted expense leaves the list', async () => {
    const api = someExpenses();
    const { user } = start('/expenses', api);

    await user.click(
      await screen.findByRole('button', { name: 'Delete Lidl expense of Dec 15, 2026' }),
    );
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Delete the Lidl expense of Dec 15, 2026?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));

    await closed(confirm);
    expect(screen.queryByText('Weekly shopping')).not.toBeInTheDocument();
    expect(api.changes).toEqual([
      { method: 'DELETE', path: `/api/expenses/${String(groceries.id)}`, body: undefined },
    ]);
  });
});
