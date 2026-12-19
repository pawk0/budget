import { z } from 'zod';

/**
 * Search parameters of the lists of transactions. Each one that is missing or makes no sense is
 * left out, rather than failing the page: a link may be old or typed by hand.
 */

/** The id of something to filter by: `?account=11`. */
export const zIdSearch = z.int().min(1).optional().catch(undefined);

/** A day of a date range, "2026-12-19". */
export const zDaySearch = z.iso.date().optional().catch(undefined);

/** A page after the first: the first page has no `?page`. */
export const zPageSearch = z.int().min(2).optional().catch(undefined);

/** A date range given backwards is taken the right way round, as the API refuses it. */
export function inOrder<T extends { from?: string | undefined; to?: string | undefined }>(
  search: T,
): T {
  const { from, to } = search;
  return from !== undefined && to !== undefined && from > to
    ? { ...search, from: to, to: from }
    : search;
}
