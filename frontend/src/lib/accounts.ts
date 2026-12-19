import { useSuspenseQuery } from '@tanstack/react-query';

import { getAccountGroupsOptions, getBankAccountsOptions } from '@/api/@tanstack/react-query.gen';
import type { AccountGroupResponse, BankAccountResponse } from '@/api/types.gen';
import { byName } from '@/lib/sort';

export interface GroupOfAccounts {
  group: AccountGroupResponse;
  accounts: BankAccountResponse[];
}

/** A function putting accounts by group as the accounts page lists them: groups and accounts by name. */
export function useByGroup(): (accounts: readonly BankAccountResponse[]) => GroupOfAccounts[] {
  const { data: groups } = useSuspenseQuery(getAccountGroupsOptions());
  return (accounts) =>
    groups
      .toSorted(byName)
      .map((group) => ({
        group,
        accounts: accounts
          .filter((account) => account.bank_account_group_id === group.id)
          .toSorted(byName),
      }))
      .filter((each) => each.accounts.length > 0);
}

/** A function putting accounts in the order `useByGroup` gives them, without the groups. */
export function useAccountOrder(): (
  accounts: readonly BankAccountResponse[],
) => BankAccountResponse[] {
  const byGroup = useByGroup();
  return (accounts) => byGroup(accounts).flatMap((each) => each.accounts);
}

/** A function giving the name of each of the user's accounts, hidden ones too, by its id. */
export function useAccountName(): (accountId: number) => string {
  const { data: accounts } = useSuspenseQuery(getBankAccountsOptions());
  const names = new Map(accounts.map(({ id, name }) => [id, name]));
  return (accountId) => names.get(accountId) ?? 'Unknown account';
}
