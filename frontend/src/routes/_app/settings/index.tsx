import { createFileRoute, redirect } from '@tanstack/react-router';

/** The settings start at their first page. */
export const Route = createFileRoute('/_app/settings/')({
  beforeLoad: () => {
    throw redirect({ to: '/settings/currencies', replace: true });
  },
});
