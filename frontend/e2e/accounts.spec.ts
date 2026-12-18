import { expect, test } from '@playwright/test';

test('a new user signs up, stays signed in across a reload, and signs out', async ({ page }) => {
  const login = `user_${Date.now()}`;

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Password').fill('secret-password');
  await page.getByRole('button', { name: 'Create account' }).click();

  // A new user starts with no accounts, in the default base currency.
  await expect(page.getByRole('heading', { name: 'Net worth' })).toBeVisible();
  await expect(page.getByRole('definition')).toHaveText(['PLN 0.00', 'PLN 0.00', 'PLN 0.00']);
  await expect(page.getByText(login)).toBeVisible();

  // The access token lives in memory only: after a reload, the refresh token cookie (sent through
  // the preview server's proxy) has to sign the user back in.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Net worth' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  // The session has ended on the server too.
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('signing in with a wrong password says so', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Login').fill('nobody');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('alert')).toHaveText('Incorrect username or password');
});
