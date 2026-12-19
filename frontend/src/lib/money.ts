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

/**
 * The exact difference `a - b` of two amounts, with two decimal places ("-1.50"). Throws on a string
 * that is not a decimal number.
 */
export function subtractMoney(a: string, b: string): string {
  return Decimal(a).minus(b).toFixed(2);
}

/** Whether two amounts are the same, however many trailing zeros each has ("1.5" and "1.50"). */
export function sameMoney(a: string, b: string): boolean {
  return Decimal(a).eq(b);
}

/** Whether an amount is below zero. */
export function isNegative(amount: string): boolean {
  return Decimal(amount).lt('0');
}

/**
 * What an expense's item costs: its quantity times its unit price, in whole cents, halves rounded
 * away from zero, as the API works it out. Both are decimal strings as `parseQuantity` and
 * `parseAmount` give them.
 */
export function lineTotal(quantity: string, unitPrice: string): string {
  return Decimal(quantity).times(unitPrice).round(2, Big.roundHalfUp).toFixed(2);
}

/**
 * What share of `whole` `part` is, as a fraction from 0 to 1 with `places` decimal places ("0.25"),
 * to size a bar or a meter by. Below zero counts as nothing and past the whole as all of it; of a
 * whole of zero or less, every part is nothing.
 */
export function shareOf(part: string, whole: string, places = 4): string {
  const of = Decimal(whole);
  if (of.lte('0')) {
    return Decimal('0').toFixed(places);
  }
  const share = Decimal(part).div(of);
  const clamped = share.lt('0') ? Decimal('0') : share.gt('1') ? Decimal('1') : share;
  return clamped.toFixed(places, Big.roundDown);
}

/** What share of `whole` `part` is, as `shareOf` takes it, in whole percent rounded down ("25"). */
export function percentOf(part: string, whole: string): string {
  return Decimal(shareOf(part, whole)).times('100').round(0, Big.roundDown).toFixed();
}

/** The largest of amounts, or "0" for none or none above zero. */
export function maxMoney(amounts: readonly string[]): string {
  return amounts
    .reduce((max, amount) => (max.gte(amount) ? max : Decimal(amount)), Decimal('0'))
    .toFixed();
}

/**
 * The ticks of a chart's axis from zero up to at least `max`: round numbers (1, 2 or 5 times a
 * power of ten apart), at most 5 of them past zero. The last is the top of the axis.
 */
export function axisTicks(max: string): string[] {
  const top = Decimal(max);
  if (top.lte('0')) {
    return ['0', '1'];
  }
  // A tenth of a power of ten at or below a fifth of the top, then the first round step that fits.
  const power = Decimal('1e' + String(top.div('5').e));
  const step =
    ['1', '2', '5', '10']
      .map((times) => power.times(times))
      .find((each) => top.div(each).lte('5')) ?? power.times('10');
  const count = Number(top.div(step).round(0, Big.roundUp).toFixed());
  return Array.from({ length: count + 1 }, (_, index) => step.times(String(index)).toFixed());
}

/** An amount shortened for an axis, without its currency ("12K", "1.5M"). */
export function formatCompact(
  amount: string,
  locales: Intl.LocalesArgument = navigator.languages,
): string {
  return new Intl.NumberFormat(locales, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount as Intl.StringNumericLiteral);
}

/** A decimal number written without the zeros that add nothing: "1.5000" is "1.5", "2.0" is "2". */
export function plainNumber(text: string): string {
  return Decimal(text).toFixed();
}

interface DecimalLimits {
  /** Digits before the decimal point, and after it, that the API stores. */
  whole: number;
  fraction: number;
  /** What the user is asked to enter when the text is no number: "an amount such as 1234.50". */
  example: string;
}

/** An amount of money: the API stores up to 15 digits, 2 of them after the decimal point. */
const AMOUNT: DecimalLimits = { whole: 13, fraction: 2, example: 'an amount such as 1234.50' };

/** A quantity, or the size of a product's package: up to 10 digits, 4 of them after the point. */
const QUANTITY: DecimalLimits = { whole: 6, fraction: 4, example: 'a number such as 1.5' };

/** An exchange rate: up to 15 digits, 8 of them after the point. */
const RATE: DecimalLimits = { whole: 7, fraction: 8, example: 'a rate such as 4.2715' };

/**
 * Why `text`, typed by the user, is not an amount of money above zero, or undefined if it is one.
 * Spaces are ignored and a decimal comma is taken for a point, as people write amounts either way.
 */
export function amountIssue(text: string): string | undefined {
  return decimalIssue(text, AMOUNT);
}

/** Why `text`, typed by the user, is not a quantity above zero, as `amountIssue` checks an amount. */
export function quantityIssue(text: string): string | undefined {
  return decimalIssue(text, QUANTITY);
}

/** Why `text`, typed by the user, is not an exchange rate above zero, as `amountIssue` checks one. */
export function rateIssue(text: string): string | undefined {
  return decimalIssue(text, RATE);
}

/**
 * An amount typed by the user as the API takes it, with two decimal places ("1 234,5" is "1234.50").
 * Throws if `amountIssue` finds something wrong with it.
 */
export function parseAmount(text: string): string {
  return parseDecimal(text, AMOUNT).toFixed(2);
}

/**
 * A quantity typed by the user as the API takes it, without zeros that add nothing ("1,50" is "1.5").
 * Throws if `quantityIssue` finds something wrong with it.
 */
export function parseQuantity(text: string): string {
  return parseDecimal(text, QUANTITY).toFixed();
}

/**
 * An exchange rate typed by the user as the API takes it, without zeros that add nothing ("4,2500"
 * is "4.25"). Throws if `rateIssue` finds something wrong with it.
 */
export function parseRate(text: string): string {
  return parseDecimal(text, RATE).toFixed();
}

function decimalIssue(text: string, limits: DecimalLimits): string | undefined {
  const plain = normalize(text);
  if (plain === '') {
    return 'Required';
  }
  const [, whole = '', fraction = ''] = /^(\d+)(?:\.(\d+))?$/.exec(plain) ?? [];
  if (whole === '') {
    return `Enter ${limits.example}`;
  }
  if (fraction.length > limits.fraction) {
    return `At most ${String(limits.fraction)} digits after the decimal point`;
  }
  if (whole.replace(/^0+/, '').length > limits.whole) {
    return 'Too large';
  }
  if (Decimal(plain).eq('0')) {
    return 'Must be more than zero';
  }
  return undefined;
}

function parseDecimal(text: string, limits: DecimalLimits): Big {
  const issue = decimalIssue(text, limits);
  if (issue !== undefined) {
    throw new Error(`Not a number (${issue}): ${text}`);
  }
  return Decimal(normalize(text));
}

function normalize(text: string): string {
  // \s includes the no-break spaces that formatted numbers use between thousands.
  return text.replace(/\s/g, '').replace(',', '.');
}
