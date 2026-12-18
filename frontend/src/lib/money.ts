/**
 * Money as the API sends it: a decimal string such as "-1234.50", never a JavaScript number. A
 * number is a binary float that cannot hold most decimal fractions exactly, so amounts stay strings
 * until they are shown; sums the frontend works out itself need a decimal library.
 */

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
