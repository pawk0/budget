import { z } from 'zod';

/**
 * The page to return to after signing in, from the URL. Only a path within this app is accepted, so
 * that a crafted link cannot send the user to another site ("//host" and "/\host" lead off-site).
 */
export const redirectSearch = z.object({
  redirect: z
    .string()
    .regex(/^\/(?![/\\])/)
    .optional()
    .catch(undefined),
});
