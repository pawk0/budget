import { http, HttpResponse, type JsonBodyType } from 'msw';

import type {
  AccountGroupCreate,
  AccountGroupResponse,
  AccountGroupUpdate,
  AccountHistoryEntry,
  BankAccountCreate,
  BankAccountResponse,
  BankAccountUpdate,
  CurrencyResponse,
  IncomeCategoryResponse,
  ShopResponse,
} from '@/api/types.gen';
import { authorized, me, netWorth, pln, unauthorized } from '@/test/api';

/**
 * An in-memory API of the user's accounts and what they refer to, for tests of the screens that
 * show and change them: requests read and change `data`, and those that change it are kept in
 * `changes`, so that a test can follow a change from the request it sends to the page it shows.
 */

export const eur = {
  id: 8,
  user_id: 1,
  name: 'Euro',
  iso_code: 'EUR',
  exchange_rate: '4.25000000',
  is_custom: false,
  updated_at: '2026-12-01T00:00:00Z',
} satisfies CurrencyResponse;

export function group(id: number, name: string, note = ''): AccountGroupResponse {
  return { id, user_id: me.id, name, note };
}

/** An account of the user's own money in PLN, with what `fields` changes. */
export function account(
  fields: Pick<BankAccountResponse, 'id' | 'name' | 'bank_account_group_id'> &
    Partial<BankAccountResponse>,
): BankAccountResponse {
  return {
    currency_id: pln.id,
    kind: 'own',
    note: '',
    is_included_in_total: true,
    is_visible: true,
    user_id: me.id,
    created_at: '2026-11-01T00:00:00Z',
    balance: '0.00',
    balance_in_user_currency: '0.00',
    ...fields,
  };
}

interface Data {
  groups: AccountGroupResponse[];
  accounts: BankAccountResponse[];
  incomeCategories: IncomeCategoryResponse[];
  shops: ShopResponse[];
  /** Each account's history, newest first, by the account's id. */
  history: Record<number, AccountHistoryEntry[]>;
}

export interface Recorded {
  method: string;
  path: string;
  body: unknown;
}

export function accountsApi(initial: Partial<Data> = {}) {
  const data: Data = {
    groups: [],
    accounts: [],
    incomeCategories: [],
    shops: [],
    history: {},
    ...initial,
  };
  const changes: Recorded[] = [];
  let nextId = 100;

  /** Keep a request that changes something, and return its body. */
  async function record(request: Request): Promise<unknown> {
    const text = await request.text();
    const body: unknown = text ? JSON.parse(text) : undefined;
    changes.push({ method: request.method, path: new URL(request.url).pathname, body });
    return body;
  }

  function created(body: JsonBodyType) {
    return HttpResponse.json(body, { status: 201 });
  }

  function refused(detail: string, status = 400) {
    return HttpResponse.json({ detail }, { status });
  }

  function findAccount(id: unknown) {
    return data.accounts.find((each) => each.id === Number(id));
  }

  const handlers = [
    // Every request but those that sign in needs the access token.
    http.all('/api/*', ({ request }) => {
      if (!new URL(request.url).pathname.startsWith('/api/auth/') && !authorized(request)) {
        return unauthorized();
      }
      return undefined;
    }),
    http.get('/api/users/me', () => HttpResponse.json(me)),
    http.get('/api/currencies', () => HttpResponse.json([pln, eur])),
    http.get('/api/currencies/:id', ({ params }) =>
      HttpResponse.json(Number(params.id) === eur.id ? eur : pln),
    ),
    http.get('/api/summaries/net-worth', () => HttpResponse.json(netWorth)),
    http.get('/api/income-categories', () => HttpResponse.json(data.incomeCategories)),
    http.get('/api/shops', () => HttpResponse.json(data.shops)),

    http.get('/api/account-groups', () => HttpResponse.json(data.groups)),
    http.post('/api/account-groups', async ({ request }) => {
      const body = (await record(request)) as AccountGroupCreate;
      const newGroup = group(nextId++, body.name, body.note);
      data.groups.push(newGroup);
      return created(newGroup);
    }),
    http.patch('/api/account-groups/:id', async ({ request, params }) => {
      const body = (await record(request)) as AccountGroupUpdate;
      const index = data.groups.findIndex(({ id }) => id === Number(params.id));
      const updated = { ...data.groups[index], ...body } as AccountGroupResponse;
      data.groups[index] = updated;
      return HttpResponse.json(updated);
    }),
    http.delete('/api/account-groups/:id', async ({ request, params }) => {
      await record(request);
      const id = Number(params.id);
      if (data.accounts.some(({ bank_account_group_id }) => bank_account_group_id === id)) {
        return refused('Cannot delete account group that has bank accounts');
      }
      data.groups = data.groups.filter((each) => each.id !== id);
      return new HttpResponse(null, { status: 204 });
    }),

    http.get('/api/bank-accounts', () => HttpResponse.json(data.accounts)),
    http.get('/api/bank-accounts/:id', ({ params }) => {
      const found = findAccount(params.id);
      return found ? HttpResponse.json(found) : refused('Bank account not found', 404);
    }),
    http.get('/api/bank-accounts/:id/history', ({ request, params }) => {
      const query = new URL(request.url).searchParams;
      const limit = Number(query.get('limit') ?? 50);
      const offset = Number(query.get('offset') ?? 0);
      const entries = data.history[Number(params.id)] ?? [];
      return HttpResponse.json({
        items: entries.slice(offset, offset + limit),
        total: entries.length,
        limit,
        offset,
      });
    }),
    http.post('/api/bank-accounts', async ({ request }) => {
      const body = (await record(request)) as BankAccountCreate;
      if (data.accounts.some(({ name }) => name === body.name)) {
        return refused('Bank account with this name already exists');
      }
      const newAccount = account({ id: nextId++, ...body });
      data.accounts.push(newAccount);
      return created(newAccount);
    }),
    http.patch('/api/bank-accounts/:id', async ({ request, params }) => {
      const body = (await record(request)) as BankAccountUpdate;
      const index = data.accounts.findIndex(({ id }) => id === Number(params.id));
      const updated = { ...data.accounts[index], ...body } as BankAccountResponse;
      data.accounts[index] = updated;
      return HttpResponse.json(updated);
    }),
    http.delete('/api/bank-accounts/:id', async ({ request, params }) => {
      await record(request);
      const id = Number(params.id);
      if ((data.history[id] ?? []).length > 0) {
        return refused('Cannot delete bank account that has income transactions');
      }
      data.accounts = data.accounts.filter((each) => each.id !== id);
      return new HttpResponse(null, { status: 204 });
    }),
  ];

  return { data, handlers, changes };
}
