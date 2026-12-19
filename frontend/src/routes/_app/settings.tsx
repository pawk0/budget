import { createFileRoute, Link, Outlet } from '@tanstack/react-router';
import { useId } from 'react';

export const Route = createFileRoute('/_app/settings')({
  component: SettingsLayout,
});

type SettingsPath =
  | '/settings/currencies'
  | '/settings/income-categories'
  | '/settings/product-categories'
  | '/settings/liability-categories'
  | '/settings/shops'
  | '/settings/products'
  | '/settings/tags';

/** The pages of the settings, in groups, as the side navigation lists them. */
const SECTIONS: { title: string; pages: { to: SettingsPath; label: string }[] }[] = [
  { title: 'Money', pages: [{ to: '/settings/currencies', label: 'Currencies' }] },
  {
    title: 'Categories',
    pages: [
      { to: '/settings/income-categories', label: 'Income categories' },
      { to: '/settings/product-categories', label: 'Product categories' },
      { to: '/settings/liability-categories', label: 'Liability categories' },
    ],
  },
  {
    title: 'Lists',
    pages: [
      { to: '/settings/shops', label: 'Shops' },
      { to: '/settings/products', label: 'Products' },
      { to: '/settings/tags', label: 'Tags' },
    ],
  },
];

/** The settings: what the user's records refer to, a page each, beside a navigation between them. */
function SettingsLayout() {
  return (
    <div className="grid gap-8 md:grid-cols-[12rem_minmax(0,1fr)]">
      <nav aria-label="Settings" className="grid content-start gap-4">
        {SECTIONS.map((section) => (
          <NavSection key={section.title} {...section} />
        ))}
      </nav>
      <Outlet />
    </div>
  );
}

function NavSection({ title, pages }: (typeof SECTIONS)[number]) {
  const titleId = useId();
  return (
    <div>
      <div id={titleId} className="px-3 text-xs font-medium text-muted-foreground uppercase">
        {title}
      </div>
      <ul aria-labelledby={titleId} className="mt-1 grid gap-0.5 text-sm">
        {pages.map(({ to, label }) => (
          <li key={to}>
            <Link
              to={to}
              className="block rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-muted data-[status=active]:font-medium data-[status=active]:text-foreground"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
