import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Outlet, redirect, useNavigate } from '@tanstack/react-router';

import { getMeOptions, logoutMutation } from '@/api/@tanstack/react-query.gen';
import { Button } from '@/components/ui/button';
import { endSession, getAccessToken } from '@/lib/session';

/** The pages of a signed-in user; anyone else is sent to sign in, and back here afterwards. */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ location }) => {
    if (!(await getAccessToken())) {
      const back = location.href === '/' ? undefined : location.href;
      throw redirect({ to: '/login', search: { redirect: back } });
    }
  },
  // 'static': the cached data if there is any, without waiting for a refetch; the component's
  // useSuspenseQuery refetches it in the background when it is stale.
  loader: ({ context: { queryClient } }) =>
    queryClient.query({ ...getMeOptions(), staleTime: 'static' }),
  component: AppLayout,
});

function AppLayout() {
  const { data: me } = useSuspenseQuery(getMeOptions());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signOut = useMutation({
    ...logoutMutation(),
    // Signed out locally even if the request failed; the server ends the session on its own later.
    onSettled: () => {
      endSession();
      queryClient.clear();
      void navigate({ to: '/login' });
    },
  });

  return (
    <div className="min-h-svh">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <span className="font-semibold">Budget</span>
            <nav aria-label="Main" className="flex items-center gap-1 text-sm">
              <NavLink to="/" exact>
                Overview
              </NavLink>
              <NavLink to="/accounts">Accounts</NavLink>
              <NavLink to="/expenses">Expenses</NavLink>
              <NavLink to="/incomes">Incomes</NavLink>
              <NavLink to="/transfers">Transfers</NavLink>
              <NavLink to="/liabilities">Liabilities</NavLink>
              <NavLink to="/settings">Settings</NavLink>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link
              to="/profile"
              aria-label={`Profile of ${me.login}`}
              className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline data-[status=active]:font-medium data-[status=active]:text-foreground"
            >
              {me.login}
            </Link>
            <Button
              variant="outline"
              size="sm"
              disabled={signOut.isPending}
              onClick={() => {
                signOut.mutate({});
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

interface NavLinkProps {
  to: '/' | '/accounts' | '/expenses' | '/incomes' | '/transfers' | '/liabilities' | '/settings';
  /** Active only on this page, not also on the pages below it. */
  exact?: boolean;
  children: string;
}

/** A link of the main navigation, marked as the current page (aria-current) where the user is. */
function NavLink({ to, exact = false, children }: NavLinkProps) {
  return (
    <Link
      to={to}
      activeOptions={{ exact }}
      className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-muted data-[status=active]:font-medium data-[status=active]:text-foreground"
    >
      {children}
    </Link>
  );
}
