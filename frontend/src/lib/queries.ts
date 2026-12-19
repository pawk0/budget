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

/** What changes with an account or its group: the accounts, and every total that counts them. */
export const ACCOUNT_QUERIES: readonly Operation[] = [
  'getBankAccounts',
  'getBankAccount',
  'getNetWorth',
  'getMonthlySummary',
  'getSpendingSummary',
];

export const ACCOUNT_GROUP_QUERIES: readonly Operation[] = ['getAccountGroups', 'getAccountGroup'];
