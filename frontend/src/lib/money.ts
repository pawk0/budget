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
