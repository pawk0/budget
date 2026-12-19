import type { SpendingGroupBy, SpendingSummary } from '@/api/types.gen';
import { formatMoney, maxMoney, sameMoney, shareOf, sumMoney } from '@/lib/money';

/** Groups shown by name; the rest are added up in one row. */
const SHOWN = 5;

/** What the rows are called: the rest of the groups, and what no group took (`other`). */
const LABELS: Record<SpendingGroupBy, { rest: string; other: string; list: string }> = {
  shop: { rest: 'Other shops', other: 'Loan instalments', list: 'Spending by shop' },
  product_category: {
    rest: 'Other categories',
    other: 'Not by category',
    list: 'Spending by category',
  },
  tag: { rest: 'Other tags', other: 'Untagged', list: 'Spending by tag' },
};

interface SpendingBreakdownProps {
  summary: SpendingSummary;
  /** The base currency, which the summary's amounts are in. */
  currencyCode: string;
}

/** The largest groups of spending, as bars with their amounts at their ends. */
export function SpendingBreakdown({ summary, currencyCode }: SpendingBreakdownProps) {
  const labels = LABELS[summary.group_by];
  const rest = summary.groups.slice(SHOWN);
  const rows = [
    ...summary.groups.slice(0, SHOWN).map(({ id, name, amount }) => ({ key: id, name, amount })),
    ...(rest.length > 0
      ? [{ key: 'rest', name: labels.rest, amount: sumMoney(rest.map(({ amount }) => amount)) }]
      : []),
    ...(sameMoney(summary.other, '0')
      ? []
      : [{ key: 'other', name: labels.other, amount: summary.other }]),
  ];
  const max = maxMoney(rows.map(({ amount }) => amount));

  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing spent this month yet.</p>;
  }
  return (
    <ul aria-label={labels.list} className="grid gap-3">
      {rows.map(({ key, name, amount }) => (
        <li key={key} className="grid gap-1">
          <span className="truncate text-sm">{name}</span>
          <span className="flex items-center gap-2">
            {/* The bar leaves room for its amount beside it. */}
            <span
              aria-hidden
              className="h-3 rounded-r bg-spending"
              style={{ width: `calc((100% - 8rem) * ${shareOf(amount, max)})` }}
            />
            <span className="text-sm text-muted-foreground tabular-nums">
              {formatMoney(amount, currencyCode)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
