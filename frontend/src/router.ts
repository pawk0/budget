import type { QueryClient } from '@tanstack/react-query';
import { createRouter, type RouterHistory } from '@tanstack/react-router';

import { RouteError } from '@/components/route-error';
import { routeTree } from '@/routeTree.gen';

/** The app's router; tests pass a memory history in place of the browser's. */
export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { queryClient },
    ...(history && { history }),
    defaultErrorComponent: RouteError,
    defaultPreload: 'intent',
    // TanStack Query caches the data, so the router should not keep its own copy of loader results.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
