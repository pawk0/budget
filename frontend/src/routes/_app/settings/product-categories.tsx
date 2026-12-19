import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';

import { getProductCategoriesOptions } from '@/api/@tanstack/react-query.gen';
import { createProductCategory, deleteProductCategory, updateProductCategory } from '@/api/sdk.gen';
import { zProductCategoryCreate } from '@/api/zod.gen';
import { EmptyState } from '@/components/empty-state';
import {
  CategoryDialog,
  type CategoryKind,
  CategoryTreeView,
} from '@/components/settings/categories';
import { Button } from '@/components/ui/button';
import { BY_CATEGORY_QUERIES, PRODUCT_CATEGORY_QUERIES, invalidate } from '@/lib/queries';

export const Route = createFileRoute('/_app/settings/product-categories')({
  // As in the _app loader: cached data where there is any.
  loader: ({ context: { queryClient } }) =>
    queryClient.query({ ...getProductCategoriesOptions(), staleTime: 'static' }),
  component: ProductCategoriesPage,
});

function ProductCategoriesPage() {
  const queryClient = useQueryClient();
  const { data: categories } = useSuspenseQuery(getProductCategoriesOptions());
  const refresh = () =>
    invalidate(queryClient, [...PRODUCT_CATEGORY_QUERIES, ...BY_CATEGORY_QUERIES]);
  const kind: CategoryKind = {
    noun: 'product category',
    schema: zProductCategoryCreate,
    nameHint: 'Such as Food, Dairy or Household.',
    deleteRule: 'Only a category without products and without categories under it can be deleted.',
    create: async (body) => {
      await createProductCategory({ body, throwOnError: true });
      await refresh();
    },
    update: async (id, body) => {
      await updateProductCategory({ path: { category_id: id }, body, throwOnError: true });
      await refresh();
    },
    remove: async (id) => {
      await deleteProductCategory({ path: { category_id: id }, throwOnError: true });
      await refresh();
    },
  };

  return (
    <section aria-labelledby="product-categories">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="product-categories" className="text-2xl font-semibold">
          Product categories
        </h1>
        <CategoryDialog
          kind={kind}
          categories={categories}
          trigger={<Button>New category</Button>}
        />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        The kinds of things you buy. Filtering expenses by a category includes those under it.
      </p>
      {categories.length === 0 ? (
        <EmptyState title="No product categories yet">
          Add one, such as Food or Household; the expense form can start one too.
        </EmptyState>
      ) : (
        <CategoryTreeView
          kind={kind}
          categories={categories}
          label="Product categories"
          renderName={({ id, name }) => (
            <Link
              to="/expenses"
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
