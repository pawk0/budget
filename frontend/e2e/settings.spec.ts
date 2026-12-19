import { expect, type Page, test } from '@playwright/test';

import { signUp } from './helpers';

/** Go to a page of the settings through the navigation. */
async function openSettings(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Settings' })
    .click();
  await page.getByRole('navigation', { name: 'Settings' }).getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

test('a user adds a currency, enters its rates, and makes it the base currency', async ({
  page,
}) => {
  await signUp(page);
  await openSettings(page, 'Currencies');
  await expect(page.getByRole('row')).toHaveText([
    'CodeNameLatest rate in PLNActions',
    'PLNPolski ZłotyBase',
  ]);

  await page.getByRole('button', { name: 'New currency' }).click();
  let dialog = page.getByRole('dialog', { name: 'New currency' });
  await dialog.getByLabel('Name').fill('Euro');
  await dialog.getByLabel('ISO code').fill('eur');
  await dialog.getByLabel('Rate in PLN').fill('4,25');
  await dialog.getByRole('button', { name: 'Add currency' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row', { name: /EUR/ })).toHaveText('EUREuro4.25');

  // A rate of an earlier day goes into the history; the latest stays the latest.
  await page.getByRole('button', { name: 'Enter rates' }).click();
  dialog = page.getByRole('dialog', { name: 'Enter exchange rates' });
  await dialog.getByLabel('Date').fill('2026-01-02');
  await dialog.getByLabel('EUR in PLN').fill('4.3');
  await dialog.getByRole('button', { name: 'Save rates' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row', { name: /EUR/ })).toHaveText('EUREuro4.25');

  await page.getByRole('link', { name: 'EUR' }).click();
  await expect(page.getByRole('heading', { name: 'EUR · Euro' })).toBeVisible();
  await expect(page.getByRole('row').last()).toHaveText('Jan 2, 20264.3Entered');
  await expect(page.getByRole('row')).toHaveCount(3);

  await page.getByRole('link', { name: /Profile of/ }).click();
  await page.getByLabel('Base currency').selectOption('EUR – Euro');
  await page.getByRole('button', { name: 'Change base currency' }).click();
  await expect(page.getByText('Totals are now in EUR.')).toBeVisible();

  // The other rates are now in euros, worked out from those in złoty.
  await openSettings(page, 'Currencies');
  await expect(page.getByRole('row')).toHaveText([
    'CodeNameLatest rate in EURActions',
    'EUREuroBase',
    'PLNPolski Złoty0.23529412',
  ]);
  await page.getByRole('link', { name: 'PLN' }).click();
  await expect(page.getByRole('row').last()).toHaveText(
    'Jan 2, 20260.23255814Worked out when the base currency changed',
  );
});

test('a user keeps the lists their records refer to', async ({ page }) => {
  await signUp(page);

  await openSettings(page, 'Income categories');
  await page.getByRole('button', { name: 'New category' }).click();
  let dialog = page.getByRole('dialog', { name: 'New income category' });
  await dialog.getByLabel('Name').fill('Salary');
  await dialog.getByRole('button', { name: 'Create category' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Add a category under Salary' }).click();
  dialog = page.getByRole('dialog', { name: 'New income category' });
  await dialog.getByLabel('Name').fill('Bonus');
  await dialog.getByRole('button', { name: 'Create category' }).click();
  await expect(dialog).toBeHidden();
  // Salary cannot go under Bonus, which is under it.
  await page.getByRole('button', { name: 'Edit Salary' }).click();
  dialog = page.getByRole('dialog', { name: 'Edit income category' });
  await expect(dialog.getByLabel('Under').getByRole('option')).toHaveText([
    'Nothing – at the top level',
  ]);
  await dialog.getByLabel('Name').fill('Pay');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Delete Pay' }).click();
  const confirm = page.getByRole('alertdialog');
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(confirm.getByRole('alert')).toHaveText(
    'Cannot delete income category that has subcategories',
  );
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('list', { name: 'Income categories' })).toContainText('PayBonus');

  await openSettings(page, 'Product categories');
  await page.getByRole('button', { name: 'New category' }).click();
  dialog = page.getByRole('dialog', { name: 'New product category' });
  await dialog.getByLabel('Name').fill('Dairy');
  await dialog.getByRole('button', { name: 'Create category' }).click();
  await expect(dialog).toBeHidden();

  await openSettings(page, 'Products');
  await page.getByRole('button', { name: 'New product' }).click();
  dialog = page.getByRole('dialog', { name: 'New product' });
  await dialog.getByLabel('Name').fill('Milk');
  await dialog.getByLabel('Package size').fill('1,5');
  await dialog.getByLabel('Unit').fill('L');
  await dialog.getByLabel('Barcode').fill('5901234123457');
  await dialog.getByRole('button', { name: 'Create product' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').last()).toHaveText('MilkBarcode 5901234123457Dairy1.5 L');

  await openSettings(page, 'Shops');
  await page.getByRole('button', { name: 'New shop' }).click();
  dialog = page.getByRole('dialog', { name: 'New shop' });
  await dialog.getByLabel('Name').fill('Lidl');
  await dialog.getByRole('button', { name: 'Create shop' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Edit Lidl' }).click();
  dialog = page.getByRole('dialog', { name: 'Edit shop' });
  await dialog.getByLabel('Name').fill('Lidl Express');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').last()).toHaveText('Lidl Express');

  await openSettings(page, 'Tags');
  await page.getByRole('button', { name: 'New tag' }).click();
  dialog = page.getByRole('dialog', { name: 'New tag' });
  await dialog.getByLabel('Name').fill('Holiday');
  await dialog.getByRole('button', { name: 'Create tag' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').last()).toHaveText('HolidayNothing yet');
  await page.getByRole('button', { name: 'Delete Holiday' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'No tags yet' })).toBeVisible();
});

test('a user changes their login and password, and signs in with them', async ({ page }) => {
  const { login, password } = await signUp(page);
  const newLogin = `${login}_new`;

  await page.getByRole('link', { name: `Profile of ${login}` }).click();
  await page.getByLabel('Login').fill(newLogin);
  await page.getByRole('button', { name: 'Change login' }).click();
  await expect(page.getByRole('link', { name: `Profile of ${newLogin}` })).toBeVisible();

  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password', { exact: true }).fill('another-password');
  await page.getByLabel('New password again').fill('another-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Your password has been changed')).toBeVisible();

  // This session stays signed in.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Login').fill(newLogin);
  await page.getByLabel('Password').fill('another-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Net worth' })).toBeVisible();
});
