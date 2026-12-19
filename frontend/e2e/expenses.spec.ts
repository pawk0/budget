import { expect, test } from '@playwright/test';

import { apiAs, type Named, named, signUp, type WithId } from './helpers';

test('a user records an expense, naming its shop and products on the way, then edits and deletes it', async ({
  page,
  request,
}) => {
  const { get, post } = await apiAs(request, await signUp(page));
  const { base_currency_id: currencyId } = await get<{ base_currency_id: number }>('/api/users/me');
  const group = await post<WithId>('/api/account-groups', { name: 'Banks' });
  const current = await post<WithId>('/api/bank-accounts', {
    name: 'Current account',
    bank_account_group_id: group.id,
    currency_id: currencyId,
  });
  // Food is one of the categories every new user starts with.
  const food = named(await get<Named[]>('/api/product-categories'), 'Food');
  await post('/api/products', {
    name: 'Bread',
    barcode: null,
    product_category_id: food.id,
    unit: 'pcs',
  });

  // The overview loaded the accounts before the API added them: load the app afresh.
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Expenses' })
    .click();
  await expect(page.getByRole('heading', { name: 'No expenses yet' })).toBeVisible();

  await page.getByRole('button', { name: 'New expense' }).click();
  const dialog = page.getByRole('dialog', { name: 'New expense' });
  // A shop of a name the user has none of is a new one.
  await dialog.getByRole('combobox', { name: 'Shop' }).fill('Żabka');
  await expect(page.getByRole('option', { name: 'New shop “Żabka”' })).toBeVisible();
  await dialog.getByLabel('Date').fill('2026-12-18');

  // A product the user has is suggested as they type.
  const first = dialog.getByRole('group', { name: 'Item 1' });
  await first.getByRole('combobox', { name: 'Product' }).fill('bre');
  await page.getByRole('option', { name: 'Bread, pcs' }).click();
  await first.getByLabel('Quantity').fill('2');
  await first.getByLabel('Unit price in PLN').fill('4,50');

  // Another is new, in its category.
  await dialog.getByRole('button', { name: 'Add item' }).click();
  const second = dialog.getByRole('group', { name: 'Item 2' });
  await second.getByRole('combobox', { name: 'Product' }).fill('Milk');
  await second.getByRole('combobox', { name: 'Product' }).press('Escape');
  await expect(second.getByText('A new product, added with the expense.')).toBeVisible();
  await second.getByLabel('Category').selectOption('Food › Groceries');
  await second.getByLabel('Package size').fill('1.5');
  await second.getByLabel('Unit', { exact: true }).fill('L');
  await second.getByLabel('Unit price in PLN').fill('3.99');

  // One account pays what the items come to.
  const payment = dialog.getByRole('group', { name: 'Payment 1' });
  await expect(payment.getByLabel('Amount in PLN')).toHaveValue('12.99');
  await dialog.getByLabel('New tag').fill('Groceries');
  await dialog.getByRole('button', { name: 'Add tag' }).click();
  await dialog.getByRole('button', { name: 'Add expense' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('row')).toHaveText([
    'DateShopPaid fromAmountActions',
    'Dec 18, 2026Żabka2 itemsGroceriesCurrent accountPLN 12.99',
  ]);
  await page.goto(`/accounts/${String(current.id)}`);
  await expect(page.getByRole('definition')).toHaveText('-PLN 12.99');

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Expenses' })
    .click();
  await page.getByRole('button', { name: 'Edit Żabka expense of Dec 18, 2026' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit expense' });
  await expect(edit.getByRole('combobox', { name: 'Shop' })).toHaveValue('Żabka');
  await expect(
    edit.getByRole('group', { name: 'Item 2' }).getByRole('combobox', { name: 'Product' }),
  ).toHaveValue('Milk, 1.5 L');
  await edit.getByRole('button', { name: 'Remove item 1' }).click();
  await expect(
    edit.getByRole('group', { name: 'Payment 1' }).getByLabel('Amount in PLN'),
  ).toHaveValue('3.99');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('row').last()).toHaveText(
    'Dec 18, 2026Żabka1 itemGroceriesCurrent accountPLN 3.99',
  );

  // A new expense finds the shop and the product made by the first, in any case.
  await page.getByRole('button', { name: 'New expense' }).click();
  const another = page.getByRole('dialog', { name: 'New expense' });
  await another.getByRole('combobox', { name: 'Shop' }).fill('żab');
  await page.getByRole('option', { name: 'Żabka' }).click();
  await expect(another.getByText('A new shop, added with the expense.')).toBeHidden();
  await another.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Delete Żabka expense of Dec 18, 2026' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'No expenses yet' })).toBeVisible();
  await page.goto(`/accounts/${String(current.id)}`);
  await expect(page.getByRole('definition')).toHaveText('PLN 0.00');
});
