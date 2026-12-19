import { z } from 'zod';

import { amountIssue, quantityIssue, rateIssue } from '@/lib/money';

/**
 * Messages for the checks of the schemas generated from the API's, which come without their own:
 * pass it as zodResolver's `error` option.
 */
export function describeIssue(issue: z.core.$ZodRawIssue): string | undefined {
  switch (issue.code) {
    case 'too_small':
      return issue.minimum === 1 ? 'Required' : `At least ${String(issue.minimum)} characters`;
    case 'too_big':
      return `At most ${String(issue.maximum)} characters`;
    case 'invalid_format':
      return 'Not in the expected format';
    default:
      return undefined;
  }
}

/** An amount of money above zero as the user types it, which `parseAmount` turns into the API's. */
export const zAmountInput = z.string().superRefine((text, context) => {
  const issue = amountIssue(text);
  if (issue !== undefined) {
    context.addIssue({ code: 'custom', message: issue });
  }
});

/** A quantity above zero as the user types it, which `parseQuantity` turns into the API's. */
export const zQuantityInput = z.string().superRefine((text, context) => {
  const issue = quantityIssue(text);
  if (issue !== undefined) {
    context.addIssue({ code: 'custom', message: issue });
  }
});

/** An exchange rate above zero as the user types it, which `parseRate` turns into the API's. */
export const zRateInput = z.string().superRefine((text, context) => {
  const issue = rateIssue(text);
  if (issue !== undefined) {
    context.addIssue({ code: 'custom', message: issue });
  }
});

/** A day from a date input, which holds "" until one is chosen. */
export const zDayInput = z.string().min(1).pipe(z.iso.date());

/** An exchange rate as `zRateInput` takes it, or nothing: "" for a field left empty. */
export const zOptionalRateInput = z.string().superRefine((text, context) => {
  const issue = text.trim() === '' ? undefined : rateIssue(text);
  if (issue !== undefined) {
    context.addIssue({ code: 'custom', message: issue });
  }
});
