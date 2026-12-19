import { expect, test } from '@playwright/test';

import { apiAs, signUp, type WithId } from './helpers';

test('a user records incomes in the categories they start with and one of their own, then filters, edits, tags and deletes them', async ({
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

  // The overview loaded the accounts before the API added them: load the app afresh.
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Incomes' })
    .click();
  await expect(page.getByRole('heading', { name: 'No incomes yet' })).toBeVisible();

  // Every new user starts with some categories.
  await page.getByRole('button', { name: 'New income' }).click();
  let dialog = page.getByRole('dialog', { name: 'New income' });
  await expect(dialog.getByLabel('Category').getByRole('option')).toHaveText([
    'Freelance',
    'Gifts',
    'Interest and dividends',
    'Other',
    'Salary',
    'Sales',
    'New category…',
  ]);
  await dialog.getByLabel('Category').selectOption('Salary');
  await dialog.getByLabel('Date').fill('2026-12-01');
  await dialog.getByLabel('Amount in PLN').fill('8000');
  await dialog.getByLabel('Note').fill('December pay');
  await dialog.getByRole('button', { name: 'Add income' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'New income' }).click();
  dialog = page.getByRole('dialog', { name: 'New income' });
  await dialog.getByLabel('Category').selectOption('New category…');
  await dialog.getByLabel('New category').fill('Lottery');
  await dialog.getByLabel('Date').fill('2026-11-20');
  await dialog.getByLabel('Amount in PLN').fill('150,50');
  await dialog.getByRole('button', { name: 'Add income' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('row')).toHaveText([
    'DateCategoryAccountAmountActions',
    'Dec 1, 2026SalaryDecember payCurrent accountPLN 8,000.00',
    'Nov 20, 2026LotteryCurrent accountPLN 150.50',
  ]);

  const filters = page.getByRole('search', { name: 'Filters' });
  await filters.getByLabel('Category').selectOption('Lottery');
  await expect(page.getByRole('row')).toHaveCount(2);
  await filters.getByLabel('Category').selectOption('Salary');
  await filters.getByLabel('From date').fill('2026-12-02');
  await expect(page.getByText('No incomes match these filters.')).toBeVisible();
  await filters.getByRole('link', { name: 'Clear filters' }).click();
  await expect(page.getByRole('row')).toHaveCount(3);

  await page.getByRole('button', { name: 'Edit Lottery income of Nov 20, 2026' }).click();
  dialog = page.getByRole('dialog', { name: 'Edit income' });
  await dialog.getByLabel('Amount in PLN').fill('200');
  await dialog.getByLabel('New tag').fill('Windfall');
  await dialog.getByRole('button', { name: 'Add tag' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').last()).toHaveText(
    'Nov 20, 2026LotteryWindfallCurrent accountPLN 200.00',
  );

  // The tag, created with the edit, filters the list.
  await filters.getByLabel('Tag').selectOption('Windfall');
  await expect(page.getByRole('row')).toHaveCount(2);
  await filters.getByRole('link', { name: 'Clear filters' }).click();
  await expect(page.getByRole('row')).toHaveCount(3);

  // The account has been credited both.
  await page.goto(`/accounts/${String(current.id)}`);
  await expect(page.getByRole('definition')).toHaveText('PLN 8,200.00');

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Incomes' })
    .click();
  await page.getByRole('button', { name: 'Delete Lottery income of Nov 20, 2026' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('row')).toHaveCount(2);
  await page.goto(`/accounts/${String(current.id)}`);
  await expect(page.getByRole('definition')).toHaveText('PLN 8,000.00');
});
