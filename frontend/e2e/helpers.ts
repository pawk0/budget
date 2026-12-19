import { randomUUID } from 'node:crypto';

import { type APIRequestContext, expect, type Page } from '@playwright/test';

/** Sign up a new user through the app, which leaves them signed in on the overview. */
export async function signUp(page: Page): Promise<{ login: string; password: string }> {
  // Random rather than the time, which two workers can sign up at in the same millisecond.
  const login = `user_${randomUUID().replaceAll('-', '')}`;
  const credentials = { login, password: 'secret-password' };
  await page.goto('/register');
  await page.getByLabel('Login').fill(credentials.login);
  await page.getByLabel('Password').fill(credentials.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Net worth' })).toBeVisible();
  return credentials;
}

export interface WithId {
  id: number;
}

export interface Named extends WithId {
  name: string;
}

/** The API as the signed-up user, to set up what a test does not do through the app. */
export async function apiAs(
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

/** The one item of a list the API returns that has this name, such as a category every user starts with. */
export function named<T extends { name: string }>(items: readonly T[], name: string): T {
  const found = items.find((item) => item.name === name);
  if (!found)
    throw new Error(`None is named ${name}: ${items.map((item) => item.name).join(', ')}`);
  return found;
}
