import type { LiabilityResponse } from '@/api/types.gen';
import { formatMoney, percentOf, shareOf } from '@/lib/money';
import { cn } from '@/lib/utils';

interface RepaidMeterProps {
  liability: LiabilityResponse;
  /** The currency of its loan account, which its amounts are in. */
  currencyCode: string;
  className?: string;
}

/** How much of what was borrowed on a liability has been repaid, as a thin bar. */
export function RepaidMeter({ liability, currencyCode, className }: RepaidMeterProps) {
  const share = shareOf(liability.total_repaid, liability.total_borrowed);
  const percent = percentOf(liability.total_repaid, liability.total_borrowed);
  const repaid = formatMoney(liability.total_repaid, currencyCode);
  const borrowed = formatMoney(liability.total_borrowed, currencyCode);

  return (
    <div
      role="meter"
      aria-label="Repaid"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Number(percent)}
      aria-valuetext={`${repaid} of ${borrowed} repaid`}
      className={cn('h-2 overflow-hidden rounded-full bg-meter-track', className)}
    >
      <div className="h-full rounded-full bg-meter" style={{ width: `calc(100% * ${share})` }} />
    </div>
  );
}
