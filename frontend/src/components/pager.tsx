import { Link } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';

interface PagerProps {
  /** The page shown, from 1. */
  page: number;
  /** Rows on all pages together. */
  total: number;
  pageSize: number;
  /** What the pages are of, for the navigation's name: "Pages of the history". */
  label: string;
}

/**
 * Links to the newer and older pages of a list sorted newest first, when it has more than one. The
 * page is the current route's `page` search parameter, left out for the first page; the other
 * search parameters, such as filters, stay as they are.
 */
export function Pager({ page, total, pageSize, label }: PagerProps) {
  if (total <= pageSize) {
    return null;
  }
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const newer = page > 2 ? page - 1 : undefined;

  return (
    <nav aria-label={label} className="mt-4 flex items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground">
        {first}–{last} of {total}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button variant="outline" size="sm" asChild>
            <Link to="." search={(prev) => ({ ...prev, page: newer })}>
              Newer
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Newer
          </Button>
        )}
        {last < total ? (
          <Button variant="outline" size="sm" asChild>
            <Link to="." search={(prev) => ({ ...prev, page: page + 1 })}>
              Older
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Older
          </Button>
        )}
      </div>
    </nav>
  );
}
