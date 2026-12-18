import { describe, expect, test } from 'vitest';

import { formatMoney } from '@/lib/money';

/** Intl separates groups and the currency with no-break spaces; plain ones are easier to read here. */
function plain(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ');
}

describe('formatMoney', () => {
  test('formats in the locale and currency given', () => {
    expect(plain(formatMoney('1234567.5', 'PLN', 'pl-PL'))).toBe('1 234 567,50 zł');
    expect(formatMoney('-1234.5', 'EUR', 'en-US')).toBe('-€1,234.50');
  });

  test('keeps every digit, which a float would not', () => {
    // 2^53 + 1 has no exact float; as a number it would come out as ...994.00.
    expect(formatMoney('9007199254740993.01', 'USD', 'en-US')).toBe('$9,007,199,254,740,993.01');
  });
});
