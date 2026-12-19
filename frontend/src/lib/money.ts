/**
 * Money as the API sends it: a decimal string such as "-1234.50", never a JavaScript number. A
 * number is a binary float that cannot hold most decimal fractions exactly (0.1 + 0.2 is
 * 0.30000000000000004), so amounts stay strings: `formatMoney` shows them and `sumMoney` adds them up.
 */
import Big from 'big.js';

/**
 * Decimal arithmetic in strict mode: it refuses a JavaScript number, and throws where a result is
 * used as one (`total + 1`, `Number(total)`), so that no float can slip in. A constructor of its own,
 * so that the setting leaves big.js as it is for any other code.
 */
const Decimal = Big();
Decimal.strict = true;

/**
 * An amount in a currency (its ISO code), formatted for display: by default as the browser's
 * preferred languages have it (jsdom prefers en-US, so tests do not depend on the machine's locale).
 */
export function formatMoney(
  amount: string,
  currency: string,
  locales: Intl.LocalesArgument = navigator.languages,
): string {
  // Intl formats a numeric string exactly, as a decimal, without turning it into a float first.
  return new Intl.NumberFormat(locales, { style: 'currency', currency }).format(
    amount as Intl.StringNumericLiteral,
  );
}

/**
 * The exact sum of amounts, as a decimal string without trailing zeros ("12.5"), or "0" for none.
 * Throws on a string that is not a decimal number.
 */
export function sumMoney(amounts: readonly string[]): string {
  return amounts.reduce((total, amount) => total.plus(amount), Decimal('0')).toFixed();
}

/** Digits an amount may have before its decimal point, as the API stores up to 15 digits, 2 of them after it. */
const MAX_WHOLE_DIGITS = 13;

/**
 * Why `text`, typed by the user, is not an amount of money above zero, or undefined if it is one.
 * Spaces are ignored and a decimal comma is taken for a point, as people write amounts either way.
 */
export function amountIssue(text: string): string | undefined {
  const plain = normalize(text);
  if (plain === '') {
    return 'Required';
  }
  const [, whole = '', fraction = ''] = /^(\d+)(?:\.(\d+))?$/.exec(plain) ?? [];
  if (whole === '') {
    return 'Enter an amount such as 1234.50';
  }
  if (fraction.length > 2) {
    return 'At most 2 digits after the decimal point';
  }
  if (whole.replace(/^0+/, '').length > MAX_WHOLE_DIGITS) {
    return 'Too large';
  }
  if (Decimal(plain).eq('0')) {
    return 'Must be more than zero';
  }
  return undefined;
}

/**
 * An amount typed by the user as the API takes it, with two decimal places ("1 234,5" is "1234.50").
 * Throws if `amountIssue` finds something wrong with it.
 */
export function parseAmount(text: string): string {
  const issue = amountIssue(text);
  if (issue !== undefined) {
    throw new Error(`Not an amount (${issue}): ${text}`);
  }
  return Decimal(normalize(text)).toFixed(2);
}

function normalize(text: string): string {
  // \s includes the no-break spaces that formatted numbers use between thousands.
  return text.replace(/\s/g, '').replace(',', '.');
}
