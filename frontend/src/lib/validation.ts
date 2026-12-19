import type { z } from 'zod';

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
