import type { QueryClient } from '@tanstack/react-query';

import type * as sdk from '@/api/sdk.gen';

/** An operation of the API, by the name the generated client gives its function and query keys. */
export type Operation = keyof typeof sdk;

/**
 * Mark every cached answer of these operations stale, whatever its parameters: those on screen are
 * fetched again now, the rest when next shown. Resolves once those on screen have been fetched.
 */
export function invalidate(queryClient: QueryClient, operations: readonly Operation[]) {
  const ids = new Set<unknown>(operations);
  return queryClient.invalidateQueries({
    // The generated query keys are [{ _id: operation, ...its parameters }].
    predicate: ({ queryKey: [key] }) =>
      typeof key === 'object' && key !== null && '_id' in key && ids.has(key._id),
  });
}

/**
 * What changes with an account or its group: the accounts, and every total that counts them, a
 * liability's among them, which adds up what moved through its loan account.
 */
export const ACCOUNT_QUERIES: readonly Operation[] = [
  'getBankAccounts',
  'getBankAccount',
  'getLiabilities',
  'getLiability',
  'getNetWorth',
  'getMonthlySummary',
  'getSpendingSummary',
];

/** What changes when money moves: the balances and histories of accounts, and the totals. */
const BALANCE_QUERIES: readonly Operation[] = [...ACCOUNT_QUERIES, 'getBankAccountHistory'];

export const INCOME_QUERIES: readonly Operation[] = [
  'getIncomes',
  'getIncome',
  // A tag lists the incomes that have it.
  'getTags',
  'getTag',
  ...BALANCE_QUERIES,
];

export const INCOME_CATEGORY_QUERIES: readonly Operation[] = [
  'getIncomeCategories',
  'getIncomeCategory',
];

export const TRANSFER_QUERIES: readonly Operation[] = [
  'getTransfers',
  'getTransfer',
  'getTags',
  'getTag',
  ...BALANCE_QUERIES,
];

export const ACCOUNT_GROUP_QUERIES: readonly Operation[] = ['getAccountGroups', 'getAccountGroup'];

export const EXPENSE_QUERIES: readonly Operation[] = [
  'getExpenses',
  'getExpense',
  'getTags',
  'getTag',
  ...BALANCE_QUERIES,
];

export const SHOP_QUERIES: readonly Operation[] = ['getShops', 'getShop'];

export const PRODUCT_QUERIES: readonly Operation[] = ['getProducts', 'getProduct'];

export const PRODUCT_CATEGORY_QUERIES: readonly Operation[] = [
  'getProductCategories',
  'getProductCategory',
];

/**
 * What else changes when a category moves, or a product changes category: incomes and expenses are
 * filtered by a category and those below it, and spending is added up by category.
 */
export const BY_CATEGORY_QUERIES: readonly Operation[] = [
  'getIncomes',
  'getExpenses',
  'getSpendingSummary',
];

export const LIABILITY_CATEGORY_QUERIES: readonly Operation[] = [
  'getLiabilityCategories',
  'getLiabilityCategory',
];

export const LIABILITY_QUERIES: readonly Operation[] = ['getLiabilities', 'getLiability'];

export const TAG_QUERIES: readonly Operation[] = ['getTags', 'getTag'];

/**
 * What changes with a currency, its rates or the user's base currency: the currencies, and every
 * amount converted into the base currency, which is nearly everything; the cache is marked stale
 * whole, rather than listing what is not.
 */
export function invalidateAll(queryClient: QueryClient) {
  return queryClient.invalidateQueries();
}
