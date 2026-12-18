import { type ErrorComponentProps, useRouter } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';

/** Shown in place of a route whose loading failed, e.g. when the API cannot be reached. */
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <div role="alert" className="mx-auto max-w-md p-8 text-center">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted-foreground">{errorMessage(error)}</p>
      <Button className="mt-4" variant="outline" onClick={() => void router.invalidate()}>
        Try again
      </Button>
    </div>
  );
}
