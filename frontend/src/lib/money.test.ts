import { describe, expect, test } from 'vitest';

import { formatMoney, sumMoney } from '@/lib/money';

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

describe('sumMoney', () => {
  test('adds exactly, where floats would not', () => {
    // As numbers, 0.1 + 0.2 is 0.30000000000000004.
    expect(sumMoney(['0.10', '0.20'])).toBe('0.3');
  });

  test('keeps every digit, with negative amounts too', () => {
    expect(sumMoney(['9007199254740993.01', '-0.01', '-3000.00'])).toBe('9007199254737993');
  });

  test('is 0 for no amounts', () => {
    expect(sumMoney([])).toBe('0');
  });

  test('gives what formatMoney shows', () => {
    expect(plain(formatMoney(sumMoney(['10.00', '2.50']), 'PLN', 'pl-PL'))).toBe('12,50 zł');
  });

  test('refuses what is not a decimal number', () => {
    expect(() => sumMoney(['10.00', '2,50'])).toThrow('Invalid number');
  });
});
