import { expect, test } from '@playwright/test';

import { apiAs, signUp, type WithId } from './helpers';

test('a user moves money into an account in another currency, then edits and deletes it', async ({
  page,
  request,
}) => {
  const { get, post } = await apiAs(request, await signUp(page));
  const { base_currency_id: plnId } = await get<{ base_currency_id: number }>('/api/users/me');
  const eur = await post<WithId>('/api/currencies', {
    name: 'Euro',
    iso_code: 'EUR',
    exchange_rate: '4.25',
  });
  const group = await post<WithId>('/api/account-groups', { name: 'Banks' });
  await post('/api/bank-accounts', {
    name: 'Current account',
    bank_account_group_id: group.id,
    currency_id: plnId,
  });
  const euros = await post<WithId>('/api/bank-accounts', {
    name: 'Euro savings',
    bank_account_group_id: group.id,
    currency_id: eur.id,
  });

  // The overview loaded the accounts before the API added them: load the app afresh.
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Transfers' })
    .click();
  await expect(page.getByRole('heading', { name: 'No transfers yet' })).toBeVisible();

  await page.getByRole('button', { name: 'New transfer' }).click();
  let dialog = page.getByRole('dialog', { name: 'New transfer' });
  await expect(dialog.getByLabel('From')).toHaveValue(/./);
  await dialog.getByLabel('From').selectOption('Current account');
  await dialog.getByLabel('To').selectOption('Euro savings');
  await dialog.getByLabel('Date').fill('2026-12-10');
  await dialog.getByLabel('Amount in PLN').fill('425');
  await dialog.getByLabel('Amount received in EUR').fill('100');
  await dialog.getByLabel('Note').fill('Holiday money');
  await dialog.getByRole('button', { name: 'Add transfer' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('row')).toHaveText([
    'DateFromToAmountActions',
    /Dec 10, 2026Current accountHoliday moneyEuro savingsPLN\s425\.00€100\.00/,
  ]);

  const what = 'transfer from Current account to Euro savings of Dec 10, 2026';
  await page.getByRole('button', { name: `Edit ${what}` }).click();
  dialog = page.getByRole('dialog', { name: 'Edit transfer' });
  await dialog.getByLabel('Amount received in EUR').fill('101');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').last()).toContainText('€101.00');

  await page.goto(`/accounts/${String(euros.id)}`);
  await expect(page.getByRole('definition')).toHaveText(/^€101\.00/);
  await expect(page.getByRole('row').last()).toContainText('Transfer from Current account');

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Transfers' })
    .click();
  await page.getByRole('button', { name: `Delete ${what}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'No transfers yet' })).toBeVisible();
});
