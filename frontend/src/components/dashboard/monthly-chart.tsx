import type { MonthFlows } from '@/api/types.gen';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMonth } from '@/lib/dates';
import { axisTicks, formatCompact, formatMoney, maxMoney, shareOf } from '@/lib/money';
import { cn } from '@/lib/utils';

interface MonthlyChartProps {
  /** Oldest first. */
  months: readonly MonthFlows[];
  /** The base currency, which the summary's amounts are in. */
  currencyCode: string;
}

/**
 * Income against spending in each month, as pairs of columns on one axis, with the amounts of a
 * month on hover and all of them in a table below. The columns are only a picture of the table, so
 * they are hidden from screen readers, which read the table instead.
 */
export function MonthlyChart({ months, currencyCode }: MonthlyChartProps) {
  const ticks = axisTicks(maxMoney(months.flatMap(({ income, spending }) => [income, spending])));
  const top = ticks.at(-1) ?? '1';
  const height = (amount: string) => ({ height: `calc(100% * ${shareOf(amount, top)})` });
  const bottom = (amount: string) => ({ bottom: `calc(100% * ${shareOf(amount, top)})` });
  const money = (amount: string) => formatMoney(amount, currencyCode);

  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <LegendKey className="bg-income">Income</LegendKey>
        <LegendKey className="bg-spending">Spending</LegendKey>
        <span className="text-muted-foreground">in {currencyCode}</span>
      </figcaption>

      <div aria-hidden className="mt-6">
        <div className="flex h-48">
          <div className="relative w-10 shrink-0 text-xs text-muted-foreground tabular-nums">
            {ticks.map((tick) => (
              <span key={tick} className="absolute right-2 translate-y-1/2" style={bottom(tick)}>
                {formatCompact(tick)}
              </span>
            ))}
          </div>
          <div className="relative flex-1">
            {ticks.map((tick) => (
              <div key={tick} className="absolute inset-x-0 border-t" style={bottom(tick)} />
            ))}
            <div className="absolute inset-0 flex">
              {months.map((month, index) => (
                <div
                  key={month.month}
                  className="group relative flex flex-1 items-end justify-center gap-0.5 px-0.5 hover:bg-muted/60"
                >
                  <div
                    className="max-w-6 flex-1 rounded-t bg-income"
                    style={height(month.income)}
                  />
                  <div
                    className="max-w-6 flex-1 rounded-t bg-spending"
                    style={height(month.spending)}
                  />
                  <div
                    className={cn(
                      'pointer-events-none absolute -top-2 z-10 hidden w-max -translate-y-full rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md group-hover:block',
                      index < 2
                        ? 'left-0'
                        : index >= months.length - 2
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2',
                    )}
                  >
                    <div className="mb-1 font-medium">{formatMonth(month.month, 'long')}</div>
                    <TooltipRow className="bg-income" label="Income" value={money(month.income)} />
                    <TooltipRow
                      className="bg-spending"
                      label="Spending"
                      value={money(month.spending)}
                    />
                    <TooltipRow label="Net" value={money(month.net)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="ml-10 flex text-xs text-muted-foreground">
          {months.map((month, index) => (
            <span
              key={month.month}
              // On a narrow screen every other month, counted from the last, has no room.
              className={cn(
                'flex-1 pt-1.5 text-center',
                (months.length - 1 - index) % 2 === 1 && 'max-sm:invisible',
              )}
            >
              {formatMonth(month.month, 'short')}
            </span>
          ))}
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          Show as a table
        </summary>
        <Table className="mt-2">
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead className="text-right">Income</TableHead>
              <TableHead className="text-right">Spending</TableHead>
              <TableHead className="text-right">Net</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {months.map((month) => (
              <TableRow key={month.month}>
                <TableCell>{formatMonth(month.month, 'long')}</TableCell>
                <TableCell className="text-right tabular-nums">{money(month.income)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(month.spending)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(month.net)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </figure>
  );
}

function LegendKey({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-2.5 rounded-sm', className)} />
      {children}
    </span>
  );
}

function TooltipRow({
  className,
  label,
  value,
}: {
  className?: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="inline-flex items-center gap-1.5">
        <span className={cn('size-2 rounded-sm', className)} />
        {label}
      </span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
