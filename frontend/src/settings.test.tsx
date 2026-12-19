import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import {
  accountsApi,
  expense,
  income,
  incomeCategory,
  liabilityCategory,
  product,
  productCategory,
  shop,
  tag,
} from '@/test/accounts-api';
import { signedIn } from '@/test/api';
import { renderApp } from '@/test/render-app';
import { server } from '@/test/server';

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

/** The text of each item of a list, its own text without that of the lists inside it. */
function itemNames(list: HTMLElement): string[] {
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.firstElementChild?.textContent ?? '');
}

describe('the settings', () => {
  test('the main navigation leads to them, starting at the currencies', async () => {
    const { user, router } = start('/', accountsApi());

    await user.click(await screen.findByRole('link', { name: 'Settings' }));

    expect(await screen.findByRole('heading', { name: 'Currencies' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/settings/currencies');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
    const nav = screen.getByRole('navigation', { name: 'Settings' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Currencies',
      'Income categories',
      'Product categories',
      'Liability categories',
      'Shops',
      'Products',
      'Tags',
    ]);
    expect(within(nav).getByRole('link', { name: 'Currencies' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(within(nav).getByRole('link', { name: 'Tags' }));
    expect(await screen.findByRole('heading', { name: 'Tags' })).toBeInTheDocument();
  });
});

describe('income categories', () => {
  const salary = incomeCategory(21, 'Salary');
  const bonus = incomeCategory(22, 'Bonus', salary.id);
  const yearly = incomeCategory(24, 'Yearly', bonus.id);
  const gifts = { ...incomeCategory(23, 'Gifts'), note: 'From family' };

  function someCategories() {
    return accountsApi({ incomeCategories: [salary, bonus, gifts, yearly] });
  }

  test('are listed each under its parent, by name, and lead to their incomes', async () => {
    const { user, router } = start('/settings/income-categories', someCategories());

    const tree = await screen.findByRole('list', { name: 'Income categories' });
    expect(itemNames(tree)).toEqual(['GiftsFrom family', 'Salary', 'Bonus', 'Yearly']);
    // Bonus is in the list inside Salary's item.
    const salaryItem = within(tree).getAllByRole('listitem')[1];
    expect(salaryItem && within(salaryItem).getAllByRole('listitem')).toHaveLength(2);

    await user.click(within(tree).getByRole('link', { name: 'Bonus' }));

    expect(await screen.findByRole('heading', { name: 'Incomes' })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ category: bonus.id });
  });

  test('a new user starts with none, and adds one at the top level', async () => {
    const api = accountsApi();
    const { user } = start('/settings/income-categories', api);

    expect(
      await screen.findByRole('heading', { name: 'No income categories yet' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New category' }));
    const dialog = await screen.findByRole('dialog', { name: 'New income category' });
    expect(within(dialog).getByLabelText('Under')).toHaveDisplayValue('Nothing – at the top level');
    await user.type(within(dialog).getByLabelText('Name'), 'Salary');
    await user.type(within(dialog).getByLabelText('Note'), 'Monthly pay');
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }));

    await closed(dialog);
    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/income-categories',
        body: { name: 'Salary', note: 'Monthly pay', parent_id: null },
      },
    ]);
    expect(await screen.findByRole('list', { name: 'Income categories' })).toHaveTextContent(
      'Salary',
    );
  });

  test('a category added under another starts there', async () => {
    const api = someCategories();
    const { user } = start('/settings/income-categories', api);

    await user.click(await screen.findByRole('button', { name: 'Add a category under Salary' }));
    const dialog = await screen.findByRole('dialog', { name: 'New income category' });
    expect(within(dialog).getByLabelText('Under')).toHaveDisplayValue('Salary');
    await user.type(within(dialog).getByLabelText('Name'), 'Base pay');
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }));

    await closed(dialog);
    expect(api.changes[0]?.body).toEqual({ name: 'Base pay', note: '', parent_id: salary.id });
    expect(itemNames(screen.getByRole('list', { name: 'Income categories' }))).toEqual([
      'GiftsFrom family',
      'Salary',
      'Base pay',
      'Bonus',
      'Yearly',
    ]);
  });

  test('a category is renamed and moved, but not under itself or one below it', async () => {
    const api = someCategories();
    const { user } = start('/settings/income-categories', api);

    await user.click(await screen.findByRole('button', { name: 'Edit Bonus' }));
    let dialog = await screen.findByRole('dialog', { name: 'Edit income category' });
    const under = within(dialog).getByLabelText('Under');
    expect(under).toHaveDisplayValue('Salary');
    expect(
      within(under)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Nothing – at the top level', 'Gifts', 'Salary']);
    await user.selectOptions(under, 'Gifts');
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Birthday');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    await user.click(screen.getByRole('button', { name: 'Edit Gifts' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit income category' });
    expect(within(dialog).getByLabelText('Note')).toHaveValue('From family');
    await user.selectOptions(within(dialog).getByLabelText('Under'), 'Salary');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(api.changes.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', '/api/income-categories/22', { name: 'Birthday', note: '', parent_id: gifts.id }],
      [
        'PATCH',
        '/api/income-categories/23',
        { name: 'Gifts', note: 'From family', parent_id: salary.id },
      ],
    ]);
    expect(itemNames(screen.getByRole('list', { name: 'Income categories' }))).toEqual([
      'Salary',
      'GiftsFrom family',
      'Birthday',
      'Yearly',
    ]);
  });

  test('says what is wrong with a name', async () => {
    const api = someCategories();
    const { user } = start('/settings/income-categories', api);

    await user.click(await screen.findByRole('button', { name: 'New category' }));
    const dialog = await screen.findByRole('dialog', { name: 'New income category' });
    await user.type(within(dialog).getByLabelText('Name'), 'Tl');
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }));

    expect(within(dialog).getByLabelText('Name')).toHaveAccessibleDescription(
      'Such as Salary, Gifts or Interest. At least 3 characters',
    );
    expect(api.changes).toEqual([]);
  });

  test('one with categories under it or incomes in it is not deleted, and says why', async () => {
    const api = accountsApi({
      incomeCategories: [salary, bonus, gifts],
      incomes: [
        income({
          id: 31,
          bank_account_id: 11,
          income_category_id: gifts.id,
          amount_in_bank_account_currency: '10.00',
        }),
      ],
    });
    const { user } = start('/settings/income-categories', api);

    await user.click(await screen.findByRole('button', { name: 'Delete Salary' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Delete Salary?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Cannot delete income category that has subcategories',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await closed(dialog);

    await user.click(screen.getByRole('button', { name: 'Delete Bonus' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete Bonus?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await closed(dialog);

    expect(itemNames(screen.getByRole('list', { name: 'Income categories' }))).toEqual([
      'GiftsFrom family',
      'Salary',
    ]);
  });
});

describe('product categories', () => {
  test('are listed in a tree, lead to their expenses, and are added under one another', async () => {
    const food = productCategory(41, 'Food');
    const dairy = productCategory(42, 'Dairy', food.id);
    const api = accountsApi({ productCategories: [dairy, food] });
    const { user, router } = start('/settings/product-categories', api);

    const tree = await screen.findByRole('list', { name: 'Product categories' });
    expect(itemNames(tree)).toEqual(['Food', 'Dairy']);

    await user.click(screen.getByRole('button', { name: 'Add a category under Dairy' }));
    const dialog = await screen.findByRole('dialog', { name: 'New product category' });
    expect(within(dialog).getByLabelText('Under')).toHaveDisplayValue('Food › Dairy');
    await user.type(within(dialog).getByLabelText('Name'), 'Cheese');
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }));
    await closed(dialog);
    expect(api.changes[0]?.body).toEqual({ name: 'Cheese', note: '', parent_id: dairy.id });
    expect(itemNames(tree)).toEqual(['Food', 'Dairy', 'Cheese']);

    await user.click(within(tree).getByRole('link', { name: 'Food' }));
    expect(await screen.findByRole('heading', { name: 'Expenses' })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ category: food.id });
  });

  test('one that products are in is not deleted', async () => {
    const food = productCategory(41, 'Food');
    const api = accountsApi({
      productCategories: [food],
      products: [product({ id: 51, name: 'Bread', product_category_id: food.id })],
    });
    const { user } = start('/settings/product-categories', api);

    await user.click(await screen.findByRole('button', { name: 'Delete Food' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Food?' });
    expect(dialog).toHaveTextContent('Only a category without products');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Cannot delete product category that has products',
    );
  });
});

describe('liability categories', () => {
  test('are added, renamed and deleted', async () => {
    const api = accountsApi({ liabilityCategories: [liabilityCategory(61, 'Mortgage')] });
    const { user } = start('/settings/liability-categories', api);

    await user.click(await screen.findByRole('button', { name: 'New category' }));
    let dialog = await screen.findByRole('dialog', { name: 'New liability category' });
    await user.type(within(dialog).getByLabelText('Name'), 'Car loan');
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }));
    await closed(dialog);

    const list = screen.getByRole('list', { name: 'Liability categories' });
    expect(itemNames(list)).toEqual(['Car loan', 'Mortgage']);

    await user.click(screen.getByRole('button', { name: 'Edit Mortgage' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit liability category' });
    await user.type(within(dialog).getByLabelText('Note'), 'For the flat');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);
    expect(list).toHaveTextContent('For the flat');

    await user.click(screen.getByRole('button', { name: 'Delete Car loan' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete Car loan?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await closed(dialog);

    expect(itemNames(list)).toEqual(['MortgageFor the flat']);
    expect(api.changes.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['POST', '/api/liability-categories', { name: 'Car loan', note: '' }],
      ['PATCH', '/api/liability-categories/61', { name: 'Mortgage', note: 'For the flat' }],
      ['DELETE', '/api/liability-categories/100', undefined],
    ]);
  });
});

describe('shops', () => {
  const lidl = shop(71, 'Lidl');
  const zabka = shop(72, 'Żabka', 'The one by the station');
  const biedronka = shop(73, 'Biedronka');

  function someShops() {
    return accountsApi({
      shops: [biedronka, lidl, zabka],
      expenses: [expense(81, { shop_id: lidl.id, expense_date: '2026-12-01T00:00:00Z' })],
    });
  }

  /** The names in the table's rows, below its header. */
  function rowNames(): string[] {
    return screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelector('td')?.textContent ?? '');
  }

  test('are listed by name, found by part of it, and lead to their expenses', async () => {
    const { user, router } = start('/settings/shops', someShops());

    await screen.findByRole('heading', { name: 'Shops' });
    expect(rowNames()).toEqual(['Biedronka', 'Lidl', 'Żabka']);
    expect(screen.getByRole('row', { name: /Żabka/ })).toHaveTextContent('The one by the station');

    await user.type(screen.getByLabelText('Search shops'), 'ŻAB');
    expect(rowNames()).toEqual(['Żabka']);
    await user.clear(screen.getByLabelText('Search shops'));
    await user.type(screen.getByLabelText('Search shops'), 'Aldi');
    expect(screen.getByText('No shops match “Aldi”.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search shops'));

    await user.click(screen.getByRole('link', { name: 'Lidl' }));
    expect(await screen.findByRole('heading', { name: 'Expenses' })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ shop: lidl.id });
  });

  test('are added and renamed, and one with expenses is not deleted', async () => {
    const api = someShops();
    const { user } = start('/settings/shops', api);

    await user.click(await screen.findByRole('button', { name: 'New shop' }));
    let dialog = await screen.findByRole('dialog', { name: 'New shop' });
    await user.type(within(dialog).getByLabelText('Name'), 'Lidl');
    await user.click(within(dialog).getByRole('button', { name: 'Create shop' }));
    // Names are unique.
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Shop with this name already exists',
    );
    await user.type(within(dialog).getByLabelText('Name'), ' Express');
    await user.click(within(dialog).getByRole('button', { name: 'Create shop' }));
    await closed(dialog);

    await user.click(screen.getByRole('button', { name: 'Edit Biedronka' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit shop' });
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Aldi');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);
    expect(rowNames()).toEqual(['Aldi', 'Lidl', 'Lidl Express', 'Żabka']);

    await user.click(screen.getByRole('button', { name: 'Delete Lidl' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete Lidl?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Cannot delete shop that has associated expenses',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await closed(dialog);

    await user.click(screen.getByRole('button', { name: 'Delete Aldi' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete Aldi?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await closed(dialog);
    expect(rowNames()).toEqual(['Lidl', 'Lidl Express', 'Żabka']);
    expect(api.changes.filter(({ method }) => method === 'PATCH')).toEqual([
      { method: 'PATCH', path: '/api/shops/73', body: { name: 'Aldi', note: '' } },
    ]);
  });

  test('a new user has none until an expense or this page adds one', async () => {
    start('/settings/shops', accountsApi());

    expect(await screen.findByRole('heading', { name: 'No shops yet' })).toBeInTheDocument();
  });
});

describe('products', () => {
  const food = productCategory(41, 'Food');
  const dairy = productCategory(42, 'Dairy', food.id);
  const household = productCategory(43, 'Household');
  const milk = product({
    id: 51,
    name: 'Milk',
    product_category_id: dairy.id,
    package_size: '1.5000',
    unit: 'L',
    barcode: '5901234123457',
  });
  const bread = product({ id: 52, name: 'Bread', product_category_id: food.id });
  const soap = product({ id: 53, name: 'Soap', product_category_id: household.id });

  function someProducts() {
    return accountsApi({
      productCategories: [food, dairy, household],
      products: [bread, milk, soap],
    });
  }

  function rows(): string[] {
    return screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent);
  }

  test('are listed with their category and package, and filtered by both', async () => {
    const { user, router } = start('/settings/products', someProducts());

    await screen.findByRole('heading', { name: 'Products' });
    expect(rows()).toEqual([
      'BreadFood1 pcs',
      'MilkBarcode 5901234123457Food › Dairy1.5 L',
      'SoapHousehold1 pcs',
    ]);

    // A category includes those below it.
    await user.selectOptions(screen.getByLabelText('Category'), 'Food');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
    expect(router.state.location.search).toEqual({ category: food.id });

    // By name or barcode.
    await user.type(screen.getByLabelText('Search products'), '590123');
    expect(rows()).toEqual(['MilkBarcode 5901234123457Food › Dairy1.5 L']);
    await user.selectOptions(screen.getByLabelText('Category'), 'Household');
    expect(await screen.findByText('No products match these filters.')).toBeInTheDocument();
  });

  test('pages through many products', async () => {
    const many = Array.from({ length: 52 }, (_, index) =>
      product({
        id: 100 + index,
        name: `Product ${String(index).padStart(2, '0')}`,
        product_category_id: food.id,
      }),
    );
    const { user, router } = start(
      '/settings/products',
      accountsApi({ productCategories: [food], products: many }),
    );

    const pages = await screen.findByRole('navigation', { name: 'Pages of products' });
    expect(pages).toHaveTextContent('1–50 of 52');
    await user.click(within(pages).getByRole('link', { name: 'Next' }));
    await waitFor(() => {
      expect(rows()).toEqual(['Product 50Food1 pcs', 'Product 51Food1 pcs']);
    });
    expect(router.state.location.search).toEqual({ page: 2 });

    // Searching starts again from the first page.
    await user.type(screen.getByLabelText('Search products'), '5');
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    expect(rows()[0]).toBe('Product 05Food1 pcs');
  });

  test('a new product has a category, a package and maybe a barcode', async () => {
    const api = someProducts();
    const { user } = start('/settings/products', api);

    await user.click(await screen.findByRole('button', { name: 'New product' }));
    const dialog = await screen.findByRole('dialog', { name: 'New product' });
    // The first category, one piece, to begin with.
    expect(within(dialog).getByLabelText('Category')).toHaveDisplayValue('Food');
    expect(within(dialog).getByLabelText('Package size')).toHaveValue('1');
    expect(within(dialog).getByLabelText('Unit')).toHaveValue('pcs');
    await user.type(within(dialog).getByLabelText('Name'), 'Butter');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food › Dairy');
    await user.clear(within(dialog).getByLabelText('Package size'));
    await user.type(within(dialog).getByLabelText('Package size'), '0,2');
    await user.clear(within(dialog).getByLabelText('Unit'));
    await user.type(within(dialog).getByLabelText('Unit'), 'kg');
    await user.type(within(dialog).getByLabelText('Barcode'), '12');
    await user.click(within(dialog).getByRole('button', { name: 'Create product' }));

    expect(within(dialog).getByLabelText('Barcode')).toHaveAccessibleDescription(
      'Optional; the expense form finds a product by it. At least 3 characters',
    );
    await user.type(within(dialog).getByLabelText('Barcode'), '345');
    await user.click(within(dialog).getByRole('button', { name: 'Create product' }));
    await closed(dialog);

    expect(api.changes).toEqual([
      {
        method: 'POST',
        path: '/api/products',
        body: {
          name: 'Butter',
          product_category_id: dairy.id,
          package_size: '0.2',
          unit: 'kg',
          barcode: '12345',
          note: '',
        },
      },
    ]);
    expect(screen.getByRole('row', { name: /Butter/ })).toHaveTextContent(
      'ButterBarcode 12345Food › Dairy0.2 kg',
    );
  });

  test('a product is edited, and its barcode taken away', async () => {
    const api = someProducts();
    const { user } = start('/settings/products', api);

    await user.click(await screen.findByRole('button', { name: 'Edit Milk, 1.5 L' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit product' });
    expect(within(dialog).getByLabelText('Package size')).toHaveValue('1.5');
    await user.clear(within(dialog).getByLabelText('Barcode'));
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    expect(api.changes).toEqual([
      {
        method: 'PATCH',
        path: '/api/products/51',
        body: {
          name: 'Milk',
          product_category_id: food.id,
          package_size: '1.5',
          unit: 'L',
          barcode: null,
          note: '',
        },
      },
    ]);
    expect(screen.getByRole('row', { name: /Milk/ })).toHaveTextContent('MilkFood1.5 L');
  });

  test('a deleted product leaves the list', async () => {
    const api = someProducts();
    const { user } = start('/settings/products', api);

    await user.click(await screen.findByRole('button', { name: 'Delete Bread, pcs' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Bread, pcs?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await closed(dialog);

    expect(rows()).toHaveLength(2);
    expect(api.changes).toEqual([{ method: 'DELETE', path: '/api/products/52', body: undefined }]);
  });

  test('without a category there is nothing to put a product in', async () => {
    const { user } = start('/settings/products', accountsApi());

    expect(
      await screen.findByRole('heading', { name: 'No product categories yet' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New product' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Add a category' }));
    expect(await screen.findByRole('heading', { name: 'Product categories' })).toBeInTheDocument();
  });
});

describe('tags', () => {
  test('lead to the incomes, expenses and transfers that have them', async () => {
    const car = tag(92, 'Car', { transfer_ids: [41] });
    const { user, router } = start('/settings/tags', accountsApi({ tags: [car] }));

    await user.click(await screen.findByRole('link', { name: '1 transfer' }));

    expect(await screen.findByRole('heading', { name: 'Transfers' })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ tag: car.id });
    expect(screen.getByLabelText('Tag')).toHaveDisplayValue('Car');
  });

  test('are listed by name with what has them, added, renamed and deleted', async () => {
    const holiday = tag(91, 'Holiday', { expense_ids: [1, 2], income_ids: [3] });
    const car = tag(92, 'Car');
    const api = accountsApi({ tags: [holiday, car] });
    const { user } = start('/settings/tags', api);

    await screen.findByRole('heading', { name: 'Tags' });
    expect(
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent),
    ).toEqual(['CarNothing yet', 'Holiday1 income, 2 expenses']);
    expect(screen.getByRole('link', { name: '1 income' })).toHaveAttribute(
      'href',
      '/incomes?tag=91',
    );
    expect(screen.getByRole('link', { name: '2 expenses' })).toHaveAttribute(
      'href',
      '/expenses?tag=91',
    );

    await user.click(screen.getByRole('button', { name: 'New tag' }));
    let dialog = await screen.findByRole('dialog', { name: 'New tag' });
    await user.type(within(dialog).getByLabelText('Name'), 'Gifts');
    await user.type(within(dialog).getByLabelText('Note'), 'For others');
    await user.click(within(dialog).getByRole('button', { name: 'Create tag' }));
    await closed(dialog);
    expect(screen.getByRole('row', { name: /Gifts/ })).toHaveTextContent(
      'GiftsFor othersNothing yet',
    );

    await user.click(screen.getByRole('button', { name: 'Edit Car' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit tag' });
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'Car costs');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await closed(dialog);

    await user.click(screen.getByRole('button', { name: 'Delete Holiday' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete Holiday?' });
    expect(dialog).toHaveTextContent('It is on 1 income, 2 expenses');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await closed(dialog);

    expect(api.changes.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['POST', '/api/tags', { name: 'Gifts', note: 'For others' }],
      ['PATCH', '/api/tags/92', { name: 'Car costs', note: '' }],
      ['DELETE', '/api/tags/91', undefined],
    ]);
    expect(
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.querySelector('td')?.textContent),
    ).toEqual(['Car costs', 'Gifts']);
  });
});
