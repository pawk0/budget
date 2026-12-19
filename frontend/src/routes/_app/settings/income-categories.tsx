import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';

import { getIncomeCategoriesOptions } from '@/api/@tanstack/react-query.gen';
import { createIncomeCategory, deleteIncomeCategory, updateIncomeCategory } from '@/api/sdk.gen';
import { zIncomeCategoryCreate } from '@/api/zod.gen';
import { EmptyState } from '@/components/empty-state';
import {
  CategoryDialog,
  type CategoryKind,
  CategoryTreeView,
} from '@/components/settings/categories';
import { Button } from '@/components/ui/button';
import { BY_CATEGORY_QUERIES, INCOME_CATEGORY_QUERIES, invalidate } from '@/lib/queries';

export const Route = createFileRoute('/_app/settings/income-categories')({
  // As in the _app loader: cached data where there is any.
  loader: ({ context: { queryClient } }) =>
    queryClient.query({ ...getIncomeCategoriesOptions(), staleTime: 'static' }),
  component: IncomeCategoriesPage,
});

function IncomeCategoriesPage() {
  const queryClient = useQueryClient();
  const { data: categories } = useSuspenseQuery(getIncomeCategoriesOptions());
  const refresh = () =>
    invalidate(queryClient, [...INCOME_CATEGORY_QUERIES, ...BY_CATEGORY_QUERIES]);
  const kind: CategoryKind = {
    noun: 'income category',
    schema: zIncomeCategoryCreate,
    nameHint: 'Such as Salary, Gifts or Interest.',
    deleteRule: 'Only a category without incomes and without categories under it can be deleted.',
    create: async (body) => {
      await createIncomeCategory({ body, throwOnError: true });
      await refresh();
    },
    update: async (id, body) => {
      await updateIncomeCategory({ path: { category_id: id }, body, throwOnError: true });
      await refresh();
    },
    remove: async (id) => {
      await deleteIncomeCategory({ path: { category_id: id }, throwOnError: true });
      await refresh();
    },
  };

  return (
    <section aria-labelledby="income-categories">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="income-categories" className="text-2xl font-semibold">
          Income categories
        </h1>
        <CategoryDialog
          kind={kind}
          categories={categories}
          trigger={<Button>New category</Button>}
        />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        The kinds of money you receive. Filtering incomes by a category includes those under it.
      </p>
      {categories.length === 0 ? (
        <EmptyState title="No income categories yet">
          Add one, such as Salary or Gifts; the income form can start one too.
        </EmptyState>
      ) : (
        <CategoryTreeView
          kind={kind}
          categories={categories}
          label="Income categories"
          renderName={({ id, name }) => (
            <Link
              to="/incomes"
              search={{ category: id }}
              className="underline-offset-4 hover:underline"
            >
              {name}
            </Link>
          )}
        />
      )}
    </section>
  );
}
