import { http, HttpResponse, type JsonBodyType } from 'msw';

import type {
  AccountGroupCreate,
  AccountGroupResponse,
  AccountGroupUpdate,
  AccountHistoryEntry,
  BankAccountCreate,
  BankAccountResponse,
  BankAccountUpdate,
  CurrencyBulkRateUpdate,
  CurrencyCreate,
  CurrencyResponse,
  CurrencyUpdate,
  ExchangeRateResponse,
  ExpenseCreate,
  ExpenseResponse,
  ExpenseUpdate,
  IncomeCategoryCreate,
  IncomeCategoryResponse,
  IncomeCategoryUpdate,
  IncomeCreate,
  IncomeResponse,
  IncomeUpdate,
  LiabilityCategoryCreate,
  LiabilityCategoryResponse,
  LiabilityCategoryUpdate,
  LiabilityCreate,
  LiabilityResponse,
  LiabilityUpdate,
  MonthFlows,
  PasswordChange,
  ProductCategoryCreate,
  ProductCategoryResponse,
  ProductCategoryUpdate,
  ProductCreate,
  ProductResponse,
  ProductUpdate,
  ShopCreate,
  ShopResponse,
  ShopUpdate,
  SpendingGroupBy,
  SpendingSummary,
  TagCreate,
  TagResponse,
  TagUpdate,
  TransferCreate,
  TransferResponse,
  TransferUpdate,
  UserResponse,
  UserUpdate,
} from '@/api/types.gen';
import { isNegative, lineTotal, sameMoney, subtractMoney, sumMoney } from '@/lib/money';
import {
  authorized,
  me,
  monthlySummary,
  netWorth,
  noSpending,
  password,
  pln,
  unauthorized,
} from '@/test/api';

/**
 * An in-memory API of the user's accounts, the money moving into and between them, and what they
 * refer to, for tests of the screens that show and change them: requests read and change `data`,
 * and those that change it are kept in `changes`, so that a test can follow a change from the
 * request it sends to the page it shows.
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

export function incomeCategory(
  id: number,
  name: string,
  parentId: number | null = null,
): IncomeCategoryResponse {
  return { id, user_id: me.id, name, note: '', parent_id: parentId };
}

/** An income in the account's currency, with what `fields` changes. */
export function income(
  fields: Pick<
    IncomeResponse,
    'id' | 'bank_account_id' | 'income_category_id' | 'amount_in_bank_account_currency'
  > &
    Partial<IncomeResponse>,
): IncomeResponse {
  return {
    user_id: me.id,
    transaction_currency_id: pln.id,
    amount_in_transaction_currency: fields.amount_in_bank_account_currency,
    amount_in_user_currency: fields.amount_in_bank_account_currency,
    income_date: '2026-12-01T09:00:00Z',
    note: '',
    tag_ids: [],
    ...fields,
  };
}

/** A transfer between accounts in one currency, with what `fields` changes. */
export function transfer(
  fields: Pick<
    TransferResponse,
    'id' | 'from_account_id' | 'to_account_id' | 'amount_in_source_currency'
  > &
    Partial<TransferResponse>,
): TransferResponse {
  return {
    user_id: me.id,
    amount_in_destination_currency: fields.amount_in_source_currency,
    amount_in_user_currency: fields.amount_in_source_currency,
    transfer_date: '2026-12-10T08:00:00Z',
    note: '',
    tag_ids: [],
    ...fields,
  };
}

export function shop(id: number, name: string, note = ''): ShopResponse {
  return { id, user_id: me.id, name, note };
}

export function productCategory(
  id: number,
  name: string,
  parentId: number | null = null,
): ProductCategoryResponse {
  return { id, user_id: me.id, name, note: '', parent_id: parentId };
}

/** A product of one piece, with what `fields` changes. */
export function product(
  fields: Pick<ProductResponse, 'id' | 'name' | 'product_category_id'> & Partial<ProductResponse>,
): ProductResponse {
  return {
    user_id: me.id,
    barcode: null,
    package_size: '1.0000',
    unit: 'pcs',
    note: '',
    ...fields,
  };
}

export function tag(id: number, name: string, used: Partial<TagResponse> = {}): TagResponse {
  return {
    id,
    user_id: me.id,
    name,
    note: '',
    income_ids: [],
    expense_ids: [],
    transfer_ids: [],
    ...used,
  };
}

export function liabilityCategory(id: number, name: string, note = ''): LiabilityCategoryResponse {
  return { id, user_id: me.id, name, note };
}

/**
 * A liability with nothing borrowed or repaid on its loan account yet, with what `fields` changes;
 * what is owed, and whether it is settled, follow from what was borrowed and repaid.
 */
export function liability(
  fields: Pick<
    LiabilityResponse,
    'id' | 'bank_account_id' | 'liability_category_id' | 'principal_amount'
  > &
    Partial<LiabilityResponse>,
): LiabilityResponse {
  const borrowed = fields.total_borrowed ?? '0.00';
  const repaid = fields.total_repaid ?? '0.00';
  const owed = subtractMoney(borrowed, repaid);
  return {
    user_id: me.id,
    product_id: null,
    start_date: '2026-06-01T00:00:00Z',
    installment_count: null,
    installment_amount: null,
    note: '',
    total_borrowed: borrowed,
    total_repaid: repaid,
    amount_owed: owed,
    is_settled: !sameMoney(borrowed, '0') && (sameMoney(owed, '0') || isNegative(owed)),
    ...fields,
  };
}

/** A currency of the user's, with what `fields` changes. */
export function currency(
  fields: Pick<CurrencyResponse, 'id' | 'iso_code' | 'name'> & Partial<CurrencyResponse>,
): CurrencyResponse {
  return {
    user_id: me.id,
    exchange_rate: '1.00000000',
    is_custom: false,
    updated_at: '2026-12-01T00:00:00Z',
    ...fields,
  };
}

/** What an expense is created or replaced with: its amounts as decimal strings. */
export type ExpenseBody = Pick<ExpenseCreate, 'shop_id' | 'expense_date'> &
  Partial<Pick<ExpenseCreate, 'transaction_currency_id' | 'note' | 'tag_ids'>> & {
    items?: { product_id: number; quantity: string; unit_price: string }[];
    payment_splits?: {
      bank_account_id: number;
      amount_in_transaction_currency: string;
      amount_in_bank_account_currency: string;
    }[];
  };

/**
 * An expense, its items and payment splits as the API answers with them, totals and all; amounts in
 * the user's currency are taken to be the same, as no test here converts them.
 */
export function expense(id: number, body: ExpenseBody): ExpenseResponse {
  const items = (body.items ?? []).map((item, index) => {
    const total = lineTotal(item.quantity, item.unit_price);
    return {
      ...item,
      id: id * 100 + index,
      user_id: me.id,
      expense_id: id,
      total_price: total,
      unit_price_in_user_currency: item.unit_price,
      total_price_in_user_currency: total,
    };
  });
  const splits = (body.payment_splits ?? []).map((split, index) => ({
    ...split,
    id: id * 100 + 50 + index,
    user_id: me.id,
    expense_id: id,
    amount_in_user_currency: split.amount_in_transaction_currency,
  }));
  const paid = toCents(sumMoney(splits.map((each) => each.amount_in_transaction_currency)));
  const itemsTotal = toCents(sumMoney(items.map((each) => each.total_price)));
  return {
    id,
    user_id: me.id,
    shop_id: body.shop_id,
    transaction_currency_id: body.transaction_currency_id ?? pln.id,
    expense_date: body.expense_date,
    note: body.note ?? '',
    tag_ids: body.tag_ids ?? [],
    amount_paid: paid,
    amount_paid_in_user_currency: paid,
    items_total: itemsTotal,
    items_total_in_user_currency: itemsTotal,
    items,
    payment_splits: splits,
  };
}

function toCents(amount: string): string {
  return lineTotal('1', amount);
}

interface Data {
  me: UserResponse;
  currencies: CurrencyResponse[];
  /** Each currency's rates in the base currency, oldest first, by the currency's id. */
  rates: Record<number, ExchangeRateResponse[]>;
  groups: AccountGroupResponse[];
  accounts: BankAccountResponse[];
  incomeCategories: IncomeCategoryResponse[];
  /** Newest first, as the API lists them. */
  incomes: IncomeResponse[];
  /** Newest first, as the API lists them. */
  transfers: TransferResponse[];
  shops: ShopResponse[];
  products: ProductResponse[];
  productCategories: ProductCategoryResponse[];
  tags: TagResponse[];
  liabilityCategories: LiabilityCategoryResponse[];
  liabilities: LiabilityResponse[];
  /** What came in and went out in some months of the monthly summary, by month ("2026-12"). */
  monthly: Record<string, Partial<MonthFlows>>;
  /** The spending summary, by what it is grouped by; none where it has none. */
  spending: Partial<Record<SpendingGroupBy, SpendingSummary>>;
  /** Newest first, as the API lists them. */
  expenses: ExpenseResponse[];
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
    me: { ...me },
    currencies: [pln, eur],
    rates: {},
    groups: [],
    accounts: [],
    incomeCategories: [],
    incomes: [],
    transfers: [],
    shops: [],
    products: [],
    productCategories: [],
    tags: [],
    liabilityCategories: [],
    liabilities: [],
    monthly: {},
    spending: {},
    expenses: [],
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

  /** Why an account cannot track a liability, as the API checks it; `id` is the one being changed. */
  function liabilityIssue(accountId: number, id?: number): string | undefined {
    if (findAccount(accountId)?.kind !== 'loan') {
      return "A liability's bank account must be a loan account";
    }
    if (data.liabilities.some((each) => each.bank_account_id === accountId && each.id !== id)) {
      return 'This loan account already belongs to another liability';
    }
    return undefined;
  }

  /**
   * The page of `rows` that a list's query asks for: on days in its range, with its tag, and that
   * `matches` it.
   */
  function page<T extends { tag_ids: number[] }>(
    request: Request,
    rows: T[],
    date: (row: T) => string,
    matches: (row: T, query: URLSearchParams) => boolean,
  ) {
    const query = new URL(request.url).searchParams;
    const limit = Number(query.get('limit') ?? 50);
    const offset = Number(query.get('offset') ?? 0);
    const from = query.get('date_from');
    const to = query.get('date_to');
    const tag = query.get('tag_id');
    const matching = rows.filter((row) => {
      const day = date(row).slice(0, 10);
      return (
        (from === null || day >= from) &&
        (to === null || day <= to) &&
        (tag === null || row.tag_ids.includes(Number(tag))) &&
        matches(row, query)
      );
    });
    return HttpResponse.json({
      items: matching.slice(offset, offset + limit),
      total: matching.length,
      limit,
      offset,
    });
  }

  /** Whether `query` has no `name`, or has it with the value `id`. */
  function filterBy(query: URLSearchParams, name: string, ...ids: number[]): boolean {
    const value = query.get(name);
    return value === null || ids.includes(Number(value));
  }

  /** The category `id` and those below it, as the API filters incomes by category. */
  function categoryAndBelow(id: number): number[] {
    const below = data.incomeCategories.filter(({ parent_id }) => parent_id === id);
    return [id, ...below.flatMap((each) => categoryAndBelow(each.id))];
  }

  /** The product categories `id` and those below it, as the API filters expenses by category. */
  function productCategoryAndBelow(id: number): number[] {
    const below = data.productCategories.filter(({ parent_id }) => parent_id === id);
    return [id, ...below.flatMap((each) => productCategoryAndBelow(each.id))];
  }

  /**
   * The rows whose name (or other text `also` gives) contains the query's `q`, in any case, by name,
   * those that start with it first; `limit` of them at most.
   */
  function search<T extends { name: string }>(
    request: Request,
    rows: T[],
    also: (row: T) => string | null = () => null,
  ) {
    const query = new URL(request.url).searchParams;
    const q = query.get('q')?.toLowerCase() ?? '';
    const limit = Number(query.get('limit') ?? rows.length);
    const starts = (row: T) => (row.name.toLowerCase().startsWith(q) ? 0 : 1);
    const found = rows
      .filter(
        (row) =>
          row.name.toLowerCase().includes(q) || (also(row)?.toLowerCase().includes(q) ?? false),
      )
      .toSorted((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name));
    return HttpResponse.json(found.slice(0, limit));
  }

  function updateIn<T extends { id: number }>(rows: T[], id: unknown, body: Partial<T>): T {
    const index = rows.findIndex((row) => row.id === Number(id));
    const updated = { ...rows[index], ...body } as T;
    rows[index] = updated;
    return updated;
  }

  function removeFrom<T extends { id: number }>(rows: T[], id: unknown): T[] {
    return rows.filter((row) => row.id !== Number(id));
  }

  function noContent() {
    return new HttpResponse(null, { status: 204 });
  }

  const handlers = [
    // Every request but those that sign in needs the access token.
    http.all('/api/*', ({ request }) => {
      if (!new URL(request.url).pathname.startsWith('/api/auth/') && !authorized(request)) {
        return unauthorized();
      }
      return undefined;
    }),
    http.get('/api/users/me', () => HttpResponse.json(data.me)),
    http.patch('/api/users/me', async ({ request }) => {
      const body = (await record(request)) as UserUpdate;
      if (body.login === 'taken') {
        return refused('Username already registered');
      }
      data.me = { ...data.me, ...body, login: body.login?.toLowerCase() ?? data.me.login };
      return HttpResponse.json(data.me);
    }),
    http.post('/api/users/me/password', async ({ request }) => {
      const body = (await record(request)) as PasswordChange;
      if (body.current_password !== password) {
        return refused('Current password is incorrect');
      }
      return noContent();
    }),

    http.get('/api/currencies', () => HttpResponse.json(data.currencies)),
    http.get('/api/currencies/:id', ({ params }) => {
      const found = data.currencies.find(({ id }) => id === Number(params.id));
      return found ? HttpResponse.json(found) : refused('Currency not found', 404);
    }),
    http.get('/api/currencies/:id/rates', ({ params }) =>
      HttpResponse.json(data.rates[Number(params.id)] ?? []),
    ),
    http.post('/api/currencies', async ({ request }) => {
      const body = (await record(request)) as CurrencyCreate;
      const newCurrency = currency({
        id: nextId++,
        ...body,
        iso_code: body.iso_code.toUpperCase(),
        exchange_rate: String(body.exchange_rate ?? '1'),
      });
      data.currencies.push(newCurrency);
      return created(newCurrency);
    }),
    http.patch('/api/currencies/:id', async ({ request, params }) => {
      const body = (await record(request)) as CurrencyUpdate as Partial<CurrencyResponse>;
      return HttpResponse.json(updateIn(data.currencies, params.id, body));
    }),
    http.delete('/api/currencies/:id', async ({ request, params }) => {
      await record(request);
      const id = Number(params.id);
      if (data.accounts.some(({ currency_id }) => currency_id === id)) {
        return refused('Cannot delete currency that has associated bank accounts');
      }
      data.currencies = removeFrom(data.currencies, id);
      return noContent();
    }),
    http.post('/api/currencies/update-rates', async ({ request }) => {
      const body = (await record(request)) as CurrencyBulkRateUpdate;
      const updated = body.updates.flatMap(({ iso_code, exchange_rate }) => {
        const found = data.currencies.find((each) => each.iso_code === iso_code);
        return found
          ? [updateIn(data.currencies, found.id, { exchange_rate: String(exchange_rate) })]
          : [];
      });
      return HttpResponse.json(updated);
    }),

    http.get('/api/summaries/net-worth', () => HttpResponse.json(netWorth)),
    http.get('/api/summaries/monthly', ({ request }) => {
      const toMonth = new URL(request.url).searchParams.get('to_month') ?? '';
      return HttpResponse.json(monthlySummary(toMonth, data.monthly));
    }),
    http.get('/api/summaries/spending', ({ request }) => {
      const groupBy = new URL(request.url).searchParams.get('group_by') as SpendingGroupBy;
      return HttpResponse.json(data.spending[groupBy] ?? noSpending(request));
    }),

    http.get('/api/liabilities', () => HttpResponse.json(data.liabilities)),
    http.post('/api/liabilities', async ({ request }) => {
      const body = (await record(request)) as LiabilityCreate;
      const issue = liabilityIssue(body.bank_account_id);
      if (issue) {
        return refused(issue);
      }
      const newLiability = liability({
        id: nextId++,
        ...body,
        principal_amount: String(body.principal_amount),
        installment_amount:
          body.installment_amount === undefined || body.installment_amount === null
            ? null
            : String(body.installment_amount),
      });
      data.liabilities.push(newLiability);
      return created(newLiability);
    }),
    http.patch('/api/liabilities/:id', async ({ request, params }) => {
      const body = (await record(request)) as LiabilityUpdate as Partial<LiabilityResponse>;
      const issue =
        body.bank_account_id === undefined
          ? undefined
          : liabilityIssue(body.bank_account_id, Number(params.id));
      if (issue) {
        return refused(issue);
      }
      return HttpResponse.json(updateIn(data.liabilities, params.id, body));
    }),
    http.delete('/api/liabilities/:id', async ({ request, params }) => {
      await record(request);
      data.liabilities = removeFrom(data.liabilities, params.id);
      return noContent();
    }),
    http.get('/api/income-categories', () => HttpResponse.json(data.incomeCategories)),
    http.post('/api/income-categories', async ({ request }) => {
      const body = (await record(request)) as IncomeCategoryCreate;
      const created = incomeCategory(nextId++, body.name, body.parent_id ?? null);
      data.incomeCategories.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch('/api/income-categories/:id', async ({ request, params }) => {
      const body = (await record(request)) as IncomeCategoryUpdate;
      return HttpResponse.json(
        updateIn(data.incomeCategories, params.id, body as Partial<IncomeCategoryResponse>),
      );
    }),
    http.delete('/api/income-categories/:id', async ({ request, params }) => {
      await record(request);
      const id = Number(params.id);
      if (data.incomeCategories.some(({ parent_id }) => parent_id === id)) {
        return refused('Cannot delete income category that has subcategories');
      }
      if (data.incomes.some(({ income_category_id }) => income_category_id === id)) {
        return refused('Cannot delete income category that has associated incomes');
      }
      data.incomeCategories = removeFrom(data.incomeCategories, id);
      return noContent();
    }),
    http.get('/api/liability-categories', () => HttpResponse.json(data.liabilityCategories)),
    http.post('/api/liability-categories', async ({ request }) => {
      const body = (await record(request)) as LiabilityCategoryCreate;
      const newCategory = liabilityCategory(nextId++, body.name, body.note);
      data.liabilityCategories.push(newCategory);
      return created(newCategory);
    }),
    http.patch('/api/liability-categories/:id', async ({ request, params }) => {
      const body = (await record(request)) as LiabilityCategoryUpdate;
      return HttpResponse.json(updateIn(data.liabilityCategories, params.id, body));
    }),
    http.delete('/api/liability-categories/:id', async ({ request, params }) => {
      await record(request);
      const id = Number(params.id);
      if (data.liabilities.some(({ liability_category_id }) => liability_category_id === id)) {
        return refused('Cannot delete liability category that has associated liabilities');
      }
      data.liabilityCategories = removeFrom(data.liabilityCategories, id);
      return noContent();
    }),

    http.get('/api/incomes', ({ request }) =>
      page(
        request,
        data.incomes,
        (each) => each.income_date,
        (each, query) =>
          filterBy(query, 'bank_account_id', each.bank_account_id) &&
          (query.get('income_category_id') === null ||
            categoryAndBelow(Number(query.get('income_category_id'))).includes(
              each.income_category_id,
            )),
      ),
    ),
    http.post('/api/incomes', async ({ request }) => {
      const { tag_ids: tagIds = [], ...body } = (await record(request)) as IncomeCreate;
      const created = income({
        id: nextId++,
        ...body,
        amount_in_transaction_currency: String(body.amount_in_transaction_currency),
        amount_in_bank_account_currency: String(body.amount_in_bank_account_currency),
        tag_ids: tagIds,
      });
      data.incomes.unshift(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch('/api/incomes/:id', async ({ request, params }) => {
      const body = (await record(request)) as IncomeUpdate as Partial<IncomeResponse>;
      return HttpResponse.json(updateIn(data.incomes, params.id, body));
    }),
    http.delete('/api/incomes/:id', async ({ request, params }) => {
      await record(request);
      data.incomes = data.incomes.filter(({ id }) => id !== Number(params.id));
      return new HttpResponse(null, { status: 204 });
    }),

    http.get('/api/transfers', ({ request }) =>
      page(
        request,
        data.transfers,
        (each) => each.transfer_date,
        (each, query) =>
          filterBy(query, 'bank_account_id', each.from_account_id, each.to_account_id),
      ),
    ),
    http.post('/api/transfers', async ({ request }) => {
      const { tag_ids: tagIds = [], ...body } = (await record(request)) as TransferCreate;
      const created = transfer({
        id: nextId++,
        ...body,
        amount_in_source_currency: String(body.amount_in_source_currency),
        amount_in_destination_currency: String(body.amount_in_destination_currency),
        tag_ids: tagIds,
      });
      data.transfers.unshift(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch('/api/transfers/:id', async ({ request, params }) => {
      const body = (await record(request)) as TransferUpdate as Partial<TransferResponse>;
      return HttpResponse.json(updateIn(data.transfers, params.id, body));
    }),
    http.delete('/api/transfers/:id', async ({ request, params }) => {
      await record(request);
      data.transfers = data.transfers.filter(({ id }) => id !== Number(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get('/api/shops', ({ request }) => search(request, data.shops)),
    http.post('/api/shops', async ({ request }) => {
      const body = (await record(request)) as ShopCreate;
      if (data.shops.some(({ name }) => name === body.name)) {
        return refused('Shop with this name already exists');
      }
      const newShop = shop(nextId++, body.name, body.note);
      data.shops.push(newShop);
      return created(newShop);
    }),
    http.patch('/api/shops/:id', async ({ request, params }) => {
      const body = (await record(request)) as ShopUpdate;
      return HttpResponse.json(updateIn(data.shops, params.id, body));
    }),
    http.delete('/api/shops/:id', async ({ request, params }) => {
      await record(request);
      if (data.expenses.some(({ shop_id }) => shop_id === Number(params.id))) {
        return refused('Cannot delete shop that has associated expenses');
      }
      data.shops = removeFrom(data.shops, params.id);
      return noContent();
    }),
    http.get('/api/products', ({ request }) =>
      search(request, data.products, ({ barcode }) => barcode),
    ),
    http.get('/api/products/:id', ({ params }) => {
      const found = data.products.find(({ id }) => id === Number(params.id));
      return found ? HttpResponse.json(found) : refused('Product not found', 404);
    }),
    http.post('/api/products', async ({ request }) => {
      const body = (await record(request)) as ProductCreate;
      const newProduct = product({
        id: nextId++,
        ...body,
        package_size: String(body.package_size ?? '1'),
      });
      data.products.push(newProduct);
      return created(newProduct);
    }),
    http.patch('/api/products/:id', async ({ request, params }) => {
      const body = (await record(request)) as ProductUpdate;
      return HttpResponse.json(
        updateIn(data.products, params.id, {
          ...body,
          ...(body.package_size !== undefined && { package_size: String(body.package_size) }),
        } as Partial<ProductResponse>),
      );
    }),
    http.delete('/api/products/:id', async ({ request, params }) => {
      await record(request);
      data.products = removeFrom(data.products, params.id);
      return noContent();
    }),
    http.get('/api/product-categories', () => HttpResponse.json(data.productCategories)),
    http.post('/api/product-categories', async ({ request }) => {
      const body = (await record(request)) as ProductCategoryCreate;
      const newCategory = productCategory(nextId++, body.name, body.parent_id ?? null);
      data.productCategories.push(newCategory);
      return created(newCategory);
    }),
    http.patch('/api/product-categories/:id', async ({ request, params }) => {
      const body = (await record(request)) as ProductCategoryUpdate;
      return HttpResponse.json(
        updateIn(data.productCategories, params.id, body as Partial<ProductCategoryResponse>),
      );
    }),
    http.delete('/api/product-categories/:id', async ({ request, params }) => {
      await record(request);
      const id = Number(params.id);
      if (data.products.some(({ product_category_id }) => product_category_id === id)) {
        return refused('Cannot delete product category that has products');
      }
      data.productCategories = removeFrom(data.productCategories, id);
      return noContent();
    }),
    http.get('/api/tags', () => HttpResponse.json(data.tags)),
    http.post('/api/tags', async ({ request }) => {
      const body = (await record(request)) as TagCreate;
      const newTag = tag(nextId++, body.name, { note: body.note ?? '' });
      data.tags.push(newTag);
      return created(newTag);
    }),
    http.patch('/api/tags/:id', async ({ request, params }) => {
      const body = (await record(request)) as TagUpdate;
      return HttpResponse.json(updateIn(data.tags, params.id, body));
    }),
    http.delete('/api/tags/:id', async ({ request, params }) => {
      await record(request);
      data.tags = removeFrom(data.tags, params.id);
      return noContent();
    }),

    http.get('/api/expenses', ({ request }) =>
      page(
        request,
        data.expenses,
        (each) => each.expense_date,
        (each, query) => {
          const category = query.get('product_category_id');
          const categories = category === null ? [] : productCategoryAndBelow(Number(category));
          return (
            filterBy(query, 'shop_id', each.shop_id) &&
            filterBy(
              query,
              'bank_account_id',
              ...each.payment_splits.map(({ bank_account_id }) => bank_account_id),
            ) &&
            (category === null ||
              each.items.some((item) =>
                categories.includes(
                  data.products.find(({ id }) => id === item.product_id)?.product_category_id ?? 0,
                ),
              ))
          );
        },
      ),
    ),
    http.post('/api/expenses', async ({ request }) => {
      const body = (await record(request)) as ExpenseBody;
      const newExpense = expense(nextId++, body);
      data.expenses.unshift(newExpense);
      return created(newExpense);
    }),
    http.patch('/api/expenses/:id', async ({ request, params }) => {
      const body = (await record(request)) as ExpenseUpdate as Partial<ExpenseBody>;
      const index = data.expenses.findIndex(({ id }) => id === Number(params.id));
      const old = data.expenses[index];
      if (!old) {
        return refused('Expense not found', 404);
      }
      const updated = expense(old.id, { ...old, ...body });
      data.expenses[index] = updated;
      return HttpResponse.json(updated);
    }),
    http.delete('/api/expenses/:id', async ({ request, params }) => {
      await record(request);
      data.expenses = data.expenses.filter(({ id }) => id !== Number(params.id));
      return new HttpResponse(null, { status: 204 });
    }),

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
      const body = (await record(request)) as BankAccountUpdate as Partial<BankAccountResponse>;
      return HttpResponse.json(updateIn(data.accounts, params.id, body));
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
