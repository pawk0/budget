import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useId } from 'react';
import { z } from 'zod';

import {
  getAccountGroupsOptions,
  getBankAccountsOptions,
  getCurrenciesOptions,
} from '@/api/@tanstack/react-query.gen';
import { deleteAccountGroup } from '@/api/sdk.gen';
import type { AccountGroupResponse, BankAccountResponse } from '@/api/types.gen';
import { AccountDialog } from '@/components/accounts/account-dialog';
import { AccountBadges, AccountBalance } from '@/components/accounts/account-summary';
import { GroupDialog } from '@/components/accounts/group-dialog';
import { ConfirmDelete } from '@/components/confirm-delete';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ACCOUNT_GROUP_QUERIES, invalidate } from '@/lib/queries';
import { byName } from '@/lib/sort';

export const Route = createFileRoute('/_app/accounts/')({
  // ?hidden=true shows the accounts the user has hidden, too.
  validateSearch: z.object({ hidden: z.boolean().optional().catch(undefined) }),
  loader: async ({ context: { queryClient } }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...getBankAccountsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getAccountGroupsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getCurrenciesOptions(), staleTime: 'static' }),
    ]);
  },
  component: AccountsPage,
});

function AccountsPage() {
  const { hidden: showHidden = false } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: accounts } = useSuspenseQuery({
    ...getBankAccountsOptions(),
    select: (data) => data.toSorted(byName),
  });
  const { data: groups } = useSuspenseQuery({
    ...getAccountGroupsOptions(),
    select: (data) => data.toSorted(byName),
  });
  const hiddenCount = accounts.filter((account) => !account.is_visible).length;
  const toggleId = useId();

  return (
    <section aria-labelledby="accounts">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="accounts" className="text-2xl font-semibold">
          Accounts
        </h1>
        <div className="flex gap-2">
          <GroupDialog trigger={<Button variant="outline">New group</Button>} />
          <AccountDialog trigger={<Button>New account</Button>} />
        </div>
      </div>

      {hiddenCount > 0 && (
        <div className="mt-4 flex items-center gap-2">
          <Checkbox
            id={toggleId}
            checked={showHidden}
            onCheckedChange={(checked) => {
              void navigate({ search: { hidden: checked === true || undefined }, replace: true });
            }}
          />
          <Label htmlFor={toggleId} className="font-normal">
            Show hidden accounts ({hiddenCount})
          </Label>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed p-8 text-center">
          <h2 className="font-semibold">No accounts yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add the accounts your money is in, such as a current account, cash or a card, and any
            loans you are paying off.
          </p>
        </div>
      ) : (
        groups.map((group) => (
          <GroupSection
            key={group.id}
            group={group}
            accounts={accounts.filter((account) => account.bank_account_group_id === group.id)}
            showHidden={showHidden}
          />
        ))
      )}
    </section>
  );
}

interface GroupSectionProps {
  group: AccountGroupResponse;
  /** All of the group's accounts, hidden ones too. */
  accounts: BankAccountResponse[];
  showHidden: boolean;
}

function GroupSection({ group, accounts, showHidden }: GroupSectionProps) {
  const queryClient = useQueryClient();
  const headingId = useId();
  const shown = showHidden ? accounts : accounts.filter((account) => account.is_visible);

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <div className="flex items-start justify-between gap-4 border-b pb-2">
        <div>
          <h2 id={headingId} className="font-semibold">
            {group.name}
          </h2>
          {group.note && <p className="text-sm text-muted-foreground">{group.note}</p>}
        </div>
        <div className="flex gap-1">
          <GroupDialog
            group={group}
            trigger={
              <Button variant="ghost" size="icon" aria-label={`Edit ${group.name}`}>
                <PencilIcon />
              </Button>
            }
          />
          <ConfirmDelete
            trigger={
              <Button variant="ghost" size="icon" aria-label={`Delete ${group.name}`}>
                <Trash2Icon />
              </Button>
            }
            title={`Delete ${group.name}?`}
            description="Only a group without accounts can be deleted, hidden ones included."
            onConfirm={async () => {
              await deleteAccountGroup({ path: { group_id: group.id }, throwOnError: true });
              await invalidate(queryClient, ACCOUNT_GROUP_QUERIES);
            }}
          />
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="px-2 py-3 text-sm text-muted-foreground">
          {accounts.length === 0
            ? 'No accounts in this group yet.'
            : 'The accounts in this group are hidden.'}
        </p>
      ) : (
        <ul className="divide-y">
          {shown.map((account) => (
            <li key={account.id}>
              <Link
                to="/accounts/$accountId"
                params={{ accountId: account.id }}
                className="flex items-center justify-between gap-4 rounded-md px-2 py-3 transition-colors hover:bg-muted/50"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{account.name}</span>
                  <AccountBadges account={account} />
                </span>
                <AccountBalance account={account} className="text-right" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
