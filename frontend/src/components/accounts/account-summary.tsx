import { useSuspenseQuery } from '@tanstack/react-query';

import { getMeOptions } from '@/api/@tanstack/react-query.gen';
import type { BankAccountResponse } from '@/api/types.gen';
import { Badge } from '@/components/ui/badge';
import { useCurrencyCode } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

/** What sets an account apart from one of the user's own money that counts in net worth. */
export function AccountBadges({ account }: { account: BankAccountResponse }) {
  return (
    <>
      {account.kind === 'loan' && <Badge variant="secondary">Loan</Badge>}
      {!account.is_included_in_total && <Badge variant="outline">Not in net worth</Badge>}
      {!account.is_visible && <Badge variant="outline">Hidden</Badge>}
    </>
  );
}

interface AccountBalanceProps {
  account: BankAccountResponse;
  large?: boolean;
  className?: string;
}

/** The account's balance in its currency, and below it in the base currency if that is another. */
export function AccountBalance({ account, large = false, className }: AccountBalanceProps) {
  const currencyCode = useCurrencyCode();
  const { data: me } = useSuspenseQuery(getMeOptions());

  return (
    <div className={cn('tabular-nums', className)}>
      <div className={large ? 'text-2xl font-semibold' : 'font-medium'}>
        {formatMoney(account.balance, currencyCode(account.currency_id))}
      </div>
      {account.currency_id !== me.base_currency_id && (
        <div className="text-sm text-muted-foreground">
          {formatMoney(account.balance_in_user_currency, currencyCode(me.base_currency_id))}
        </div>
      )}
    </div>
  );
}
