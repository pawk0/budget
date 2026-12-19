import type { BankAccountResponse } from '@/api/types.gen';
import { NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { useByGroup } from '@/lib/accounts';

/** Options of a select for `accounts`, by their ids, under the names of their groups. */
export function AccountOptions({ accounts }: { accounts: readonly BankAccountResponse[] }) {
  const byGroup = useByGroup();

  return byGroup(accounts).map(({ group, accounts: inGroup }) => (
    <NativeSelectOptGroup key={group.id} label={group.name}>
      {inGroup.map((account) => (
        <NativeSelectOption key={account.id} value={String(account.id)}>
          {account.is_visible ? account.name : `${account.name} (hidden)`}
        </NativeSelectOption>
      ))}
    </NativeSelectOptGroup>
  ));
}
