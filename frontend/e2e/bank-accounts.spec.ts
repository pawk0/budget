import { type APIRequestContext, expect, type Page, test } from '@playwright/test';

/** Sign up a new user through the app, which leaves them signed in on the overview. */
async function signUp(page: Page): Promise<{ login: string; password: string }> {
  const credentials = { login: `user_${String(Date.now())}`, password: 'secret-password' };
  await page.goto('/register');
  await page.getByLabel('Login').fill(credentials.login);
  await page.getByLabel('Password').fill(credentials.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Net worth' })).toBeVisible();
  return credentials;
}

test('a new user adds an account and its group, edits, hides and deletes them', async ({
  page,
}) => {
  await signUp(page);

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Accounts' })
    .click();
  await expect(page.getByRole('heading', { name: 'No accounts yet' })).toBeVisible();

  // The first account starts the first group.
  await page.getByRole('button', { name: 'New account' }).click();
  let dialog = page.getByRole('dialog', { name: 'New account' });
  await dialog.getByLabel('Name').fill('Current account');
  await dialog.getByRole('textbox', { name: 'Group' }).fill('Banks');
  await dialog.getByRole('button', { name: 'Create account' }).click();
  await expect(dialog).toBeHidden();
  const banks = page.getByRole('region', { name: 'Banks' });
  await expect(banks.getByRole('link')).toHaveText(/Current account.*PLN\s0\.00/);

  await banks.getByRole('link', { name: /Current account/ }).click();
  await expect(page.getByRole('heading', { name: 'Current account' })).toBeVisible();
  await expect(page.getByText('No money has moved into or out of this account yet.')).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  dialog = page.getByRole('dialog', { name: 'Edit Current account' });
  await dialog.getByLabel('Name').fill('Old account');
  await dialog.getByRole('checkbox', { name: 'Hide from the list of accounts' }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Old account' })).toBeVisible();
  await expect(page.getByText('Hidden', { exact: true })).toBeVisible();

  // Hidden from the list until asked for.
  await page.getByRole('link', { name: 'Accounts', exact: true }).first().click();
  await expect(banks.getByText('The accounts in this group are hidden.')).toBeVisible();
  await page.getByLabel('Show hidden accounts (1)').check();
  await banks.getByRole('link', { name: /Old account/ }).click();

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/accounts$/);
  await expect(banks.getByText('No accounts in this group yet.')).toBeVisible();

  await banks.getByRole('button', { name: 'Delete Banks' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'No accounts yet' })).toBeVisible();
});

interface WithId {
  id: number;
}

/** The API as the signed-up user, for what the app has no screens for yet. */
async function apiAs(
  request: APIRequestContext,
  { login, password }: { login: string; password: string },
) {
  const signIn = await request.post('/api/auth/login', { form: { username: login, password } });
  const { access_token: token } = (await signIn.json()) as { access_token: string };
  const headers = { Authorization: `Bearer ${token}` };
  return {
    get: async <T>(path: string): Promise<T> => {
      const response = await request.get(path, { headers });
      expect(response.status(), `GET ${path}: ${await response.text()}`).toBe(200);
      return (await response.json()) as T;
    },
    post: async <T>(path: string, data: object): Promise<T> => {
      const response = await request.post(path, { data, headers });
      expect(response.status(), `POST ${path}: ${await response.text()}`).toBe(201);
      return (await response.json()) as T;
    },
  };
}

test("an account's history shows what moved money in and out, with the balance after each", async ({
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
  const savings = await post<WithId>('/api/bank-accounts', {
    name: 'Savings',
    bank_account_group_id: group.id,
    currency_id: currencyId,
  });
  const salary = await post<WithId>('/api/income-categories', { name: 'Salary' });
  const shop = await post<WithId>('/api/shops', { name: 'Corner shop' });
  await post('/api/incomes', {
    bank_account_id: current.id,
    income_category_id: salary.id,
    transaction_currency_id: currencyId,
    income_date: '2026-12-01T09:00:00Z',
    amount_in_transaction_currency: '8000.00',
    amount_in_bank_account_currency: '8000.00',
    note: 'December pay',
  });
  await post('/api/expenses', {
    shop_id: shop.id,
    transaction_currency_id: currencyId,
    expense_date: '2026-12-05T18:30:00Z',
    payment_splits: [
      {
        bank_account_id: current.id,
        amount_in_transaction_currency: '123.45',
        amount_in_bank_account_currency: '123.45',
      },
    ],
  });
  await post('/api/transfers', {
    from_account_id: current.id,
    to_account_id: savings.id,
    amount_in_source_currency: '1000.00',
    amount_in_destination_currency: '1000.00',
    transfer_date: '2026-12-10T08:00:00Z',
  });

  await page.goto(`/accounts/${String(current.id)}`);

  await expect(page.getByRole('definition')).toHaveText('PLN 6,876.55');
  await expect(page.getByRole('row')).toHaveText([
    'DateDetailsAmountBalance',
    'Dec 10, 2026Transfer to Savings-PLN 1,000.00PLN 6,876.55',
    'Dec 5, 2026Expense: Corner shop-PLN 123.45PLN 7,876.55',
    'Dec 1, 2026Income: SalaryDecember payPLN 8,000.00PLN 8,000.00',
  ]);
});
