import { describe, expect, test } from 'vitest';

import {
  amountIssue,
  axisTicks,
  formatCompact,
  formatMoney,
  isNegative,
  lineTotal,
  maxMoney,
  parseAmount,
  parseQuantity,
  parseRate,
  percentOf,
  plainNumber,
  quantityIssue,
  rateIssue,
  sameMoney,
  shareOf,
  subtractMoney,
  sumMoney,
} from '@/lib/money';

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

describe('quantityIssue and parseQuantity', () => {
  test('take quantities with up to four decimal places, without zeros that add nothing', () => {
    expect(parseQuantity('1,5')).toBe('1.5');
    expect(parseQuantity('0.3550')).toBe('0.355');
    expect(parseQuantity('2')).toBe('2');
    expect(parseQuantity('999999.9999')).toBe('999999.9999');
  });

  test('say what is wrong with anything else', () => {
    expect(quantityIssue('')).toBe('Required');
    expect(quantityIssue('a few')).toBe('Enter a number such as 1.5');
    expect(quantityIssue('0.12345')).toBe('At most 4 digits after the decimal point');
    expect(quantityIssue('1000000')).toBe('Too large');
    expect(quantityIssue('0')).toBe('Must be more than zero');
    expect(() => parseQuantity('-1')).toThrow('Enter a number such as 1.5');
  });
});

describe('rateIssue and parseRate', () => {
  test('take rates with up to eight decimal places, without zeros that add nothing', () => {
    expect(parseRate('4,2500')).toBe('4.25');
    expect(parseRate('0.00012345')).toBe('0.00012345');
    expect(parseRate('1 000')).toBe('1000');
    expect(parseRate('9999999.99999999')).toBe('9999999.99999999');
  });

  test('say what is wrong with anything else', () => {
    expect(rateIssue('')).toBe('Required');
    expect(rateIssue('high')).toBe('Enter a rate such as 4.2715');
    expect(rateIssue('0.123456789')).toBe('At most 8 digits after the decimal point');
    expect(rateIssue('10000000')).toBe('Too large');
    expect(rateIssue('0')).toBe('Must be more than zero');
  });
});

describe('lineTotal', () => {
  test('rounds to whole cents, halves up, as the API does', () => {
    expect(lineTotal('0.355', '12.99')).toBe('4.61');
    expect(lineTotal('1', '0.125')).toBe('0.13');
    expect(lineTotal('3', '0.10')).toBe('0.30');
  });

  test('rounds halves away from zero below it too', () => {
    expect(lineTotal('1', '-0.125')).toBe('-0.13');
  });
});

describe('comparing amounts', () => {
  test('subtracts exactly, with two decimal places', () => {
    expect(subtractMoney('0.30', '0.1')).toBe('0.20');
    expect(subtractMoney('1', '2.5')).toBe('-1.50');
  });

  test('takes amounts with other trailing zeros for the same', () => {
    expect(sameMoney('1.5', '1.50')).toBe(true);
    expect(sameMoney('1.5', '1.51')).toBe(false);
    expect(isNegative('-0.01')).toBe(true);
    expect(isNegative('0.00')).toBe(false);
  });

  test('plainNumber drops the zeros that add nothing', () => {
    expect(plainNumber('1.5000')).toBe('1.5');
    expect(plainNumber('2.0')).toBe('2');
  });
});

describe('shares, for bars and meters', () => {
  test('a part of a whole, from nothing to all of it', () => {
    expect(shareOf('45000.00', '300000.00')).toBe('0.1500');
    expect(shareOf('1', '3', 2)).toBe('0.33');
    // More than the whole fills it; less than nothing, or of nothing, shows nothing.
    expect(shareOf('400', '300')).toBe('1.0000');
    expect(shareOf('-5', '300')).toBe('0.0000');
    expect(shareOf('5', '0.00')).toBe('0.0000');
  });

  test('in whole percent, rounded down so that only all of it is 100', () => {
    expect(percentOf('45000.00', '300000.00')).toBe('15');
    expect(percentOf('2399.99', '2400.00')).toBe('99');
    expect(percentOf('2400.00', '2400.00')).toBe('100');
  });

  test('the largest amount, or zero', () => {
    expect(maxMoney(['12.50', '1200.00', '-3000'])).toBe('1200');
    expect(maxMoney([])).toBe('0');
    expect(maxMoney(['-1'])).toBe('0');
  });
});

describe('axisTicks', () => {
  test('round steps from zero to just past the largest amount', () => {
    expect(axisTicks('1234.56')).toEqual(['0', '500', '1000', '1500']);
    expect(axisTicks('5000')).toEqual(['0', '1000', '2000', '3000', '4000', '5000']);
    expect(axisTicks('8200.00')).toEqual(['0', '2000', '4000', '6000', '8000', '10000']);
    expect(axisTicks('0.04')).toEqual(['0', '0.01', '0.02', '0.03', '0.04']);
  });

  test('an axis with nothing on it still has a top', () => {
    expect(axisTicks('0')).toEqual(['0', '1']);
  });
});

test('formatCompact shortens an amount for an axis', () => {
  expect(formatCompact('12000', 'en-US')).toBe('12K');
  expect(formatCompact('1500000', 'en-US')).toBe('1.5M');
  expect(formatCompact('500', 'en-US')).toBe('500');
});
