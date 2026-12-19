import './index.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { configureApiClient } from '@/lib/api';
import { createAppRouter } from '@/router';

const queryClient = new QueryClient();
const router = createAppRouter(queryClient);

// When the server ends the session, drop the user's data and re-check the route, which sends them
// to sign in.
configureApiClient(() => {
  queryClient.clear();
  void router.invalidate();
});

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
