import type { ReactNode } from 'react';

/** What a page shows in place of a list that has nothing in it yet, and how to start one. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-8 rounded-lg border border-dashed p-8 text-center">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
