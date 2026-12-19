import { expect, test } from '@playwright/test';

import { apiAs, signUp, type WithId } from './helpers';

test('a user follows a loan from its terms to the dashboard', async ({ page, request }) => {
  const { get, post } = await apiAs(request, await signUp(page));
  const { base_currency_id: plnId } = await get<{ base_currency_id: number }>('/api/users/me');
  const banks = await post<WithId>('/api/account-groups', { name: 'Banks' });
  const loans = await post<WithId>('/api/account-groups', { name: 'Loans' });
  const current = await post<WithId>('/api/bank-accounts', {
    name: 'Current account',
    bank_account_group_id: banks.id,
    currency_id: plnId,
  });
  const carLoan = await post<WithId>('/api/bank-accounts', {
    name: 'Car loan',
    bank_account_group_id: loans.id,
    currency_id: plnId,
    kind: 'loan',
  });

  // The overview loaded the accounts before the API added them: load the app afresh.
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Liabilities' })
    .click();
  await expect(page.getByRole('heading', { name: 'No liabilities yet' })).toBeVisible();

  await page.getByRole('button', { name: 'New liability' }).click();
  const dialog = page.getByRole('dialog', { name: 'New liability' });
  await expect(dialog.getByLabel('Loan account')).toHaveValue(String(carLoan.id));
  // One of the categories every new user starts with.
  await dialog.getByLabel('Category').selectOption('Car loan');
  await dialog.getByLabel('Amount borrowed in PLN').fill('5000');
  await dialog.getByLabel('Start date').fill('2026-11-02');
  await dialog.getByLabel('Instalments', { exact: true }).fill('10');
  await dialog.getByLabel('Instalment in PLN').fill('500');
  await dialog.getByRole('button', { name: 'Add liability' }).click();
  await expect(dialog).toBeHidden();

  const item = page.getByRole('listitem', { name: 'Car loan' });
  await expect(item).toContainText('Car loan · Started Nov 2, 2026 · Agreed PLN 5,000.00');
  await expect(item).toContainText('Nothing borrowed yet');

  // The payout, and the first instalment, recorded on the loan account.
  const now = new Date().toISOString();
  await post('/api/transfers', {
    from_account_id: carLoan.id,
    to_account_id: current.id,
    amount_in_source_currency: '5000',
    amount_in_destination_currency: '5000',
    transfer_date: now,
  });
  await post('/api/transfers', {
    from_account_id: current.id,
    to_account_id: carLoan.id,
    amount_in_source_currency: '500',
    amount_in_destination_currency: '500',
    transfer_date: now,
  });

  await page.reload();
  await expect(item).toContainText(/PLN\s4,500\.00/);
  await expect(item).toContainText(/PLN\s500\.00 of PLN\s5,000\.00 repaid \(10%\)/);
  await expect(item.getByRole('meter', { name: 'Repaid' })).toHaveAttribute('aria-valuenow', '10');

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Overview' })
    .click();
  const thisMonth = page.getByRole('region', { name: 'This month' });
  await expect(thisMonth.getByRole('definition')).toHaveText([
    /^PLN\s0\.00$/,
    /^PLN\s500\.00$/,
    /^-PLN\s500\.00$/,
    /^PLN\s5,000\.00$/,
  ]);
  await expect(
    thisMonth.getByRole('list', { name: 'Spending by shop' }).getByRole('listitem'),
  ).toHaveText([/Loan instalments\s*PLN\s500\.00/]);
  await expect(
    page.getByRole('list', { name: 'Liabilities being repaid' }).getByRole('listitem'),
  ).toHaveText([/Car loan\s*Owed PLN\s4,500\.00/]);
});
