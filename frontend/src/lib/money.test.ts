import { describe, expect, test } from 'vitest';

import { amountIssue, formatMoney, parseAmount, sumMoney } from '@/lib/money';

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

describe('amountIssue and parseAmount', () => {
  test('take amounts as people type them, with two decimal places', () => {
    expect(parseAmount('1234.5')).toBe('1234.50');
    expect(parseAmount(' 1 234,56 ')).toBe('1234.56');
    expect(parseAmount('1\u00a0234')).toBe('1234.00');
    expect(parseAmount('0.01')).toBe('0.01');
    expect(parseAmount('9999999999999.99')).toBe('9999999999999.99');
  });

  test('say what is wrong with anything else', () => {
    expect(amountIssue('')).toBe('Required');
    expect(amountIssue('  ')).toBe('Required');
    for (const text of ['abc', '12.', '.5', '-5', '1,234.50', '1e3', '12.3.4']) {
      expect(amountIssue(text), text).toBe('Enter an amount such as 1234.50');
    }
    expect(amountIssue('1.234')).toBe('At most 2 digits after the decimal point');
    expect(amountIssue('10000000000000')).toBe('Too large');
    expect(amountIssue('0,00')).toBe('Must be more than zero');
    expect(amountIssue('12,50')).toBeUndefined();
  });

  test('parseAmount refuses what is not an amount', () => {
    expect(() => parseAmount('0')).toThrow('Must be more than zero');
  });
});
