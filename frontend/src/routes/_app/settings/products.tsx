import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';

import { getProductCategoriesOptions, getProductsOptions } from '@/api/@tanstack/react-query.gen';
import { deleteProduct } from '@/api/sdk.gen';
import type { ProductResponse } from '@/api/types.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
import { Filters, SearchFilter } from '@/components/filters';
import { FormField } from '@/components/form-field';
import { Pager } from '@/components/pager';
import { ProductDialog } from '@/components/settings/product-dialog';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { categoryAndBelow, categoryPaths } from '@/lib/categories';
import { plainNumber } from '@/lib/money';
import { contains, productLabel } from '@/lib/products';
import { invalidate, PRODUCT_QUERIES } from '@/lib/queries';
import { zIdSearch, zPageSearch } from '@/lib/search';

/** Products on a page. */
const PAGE_SIZE = 50;

export const Route = createFileRoute('/_app/settings/products')({
  validateSearch: z.object({
    /** Only products in this category or one below it. */
    category: zIdSearch,
    page: zPageSearch,
  }),
  loader: async ({ context: { queryClient } }) => {
    // As in the _app loader: cached data where there is any.
    await Promise.all([
      queryClient.query({ ...getProductsOptions(), staleTime: 'static' }),
      queryClient.query({ ...getProductCategoriesOptions(), staleTime: 'static' }),
    ]);
  },
  component: ProductsPage,
});

function ProductsPage() {
  const { category, page = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  // The API lists them by name.
  const { data: products } = useSuspenseQuery(getProductsOptions());
  const { data: categories } = useSuspenseQuery(getProductCategoriesOptions());
  const paths = categoryPaths(categories);
  const [search, setSearch] = useState('');

  const inCategory = category === undefined ? undefined : categoryAndBelow(categories, category);
  const shown = products.filter(
    (product) =>
      (inCategory === undefined || inCategory.has(product.product_category_id)) &&
      (contains(product.name, search) || contains(product.barcode ?? '', search)),
  );
  const filtered = category !== undefined || search.trim() !== '';

  return (
    <section aria-labelledby="products">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="products" className="text-2xl font-semibold">
          Products
        </h1>
        {categories.length > 0 && <ProductDialog trigger={<Button>New product</Button>} />}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        What you buy, each in a category. The expense form adds the products it is given a new name
        for.
      </p>

      {products.length === 0 ? (
        categories.length > 0 ? (
          <EmptyState title="No products yet">
            Add the things you buy, or name a new one when you record an expense.
          </EmptyState>
        ) : (
          <EmptyState title="No product categories yet">
            Each product is in a category.{' '}
            <Link to="/settings/product-categories" className="underline underline-offset-4">
              Add a category
            </Link>{' '}
            first, or name a new product when you record an expense.
          </EmptyState>
        )
      ) : (
        <>
          <Filters>
            <SearchFilter
              label="Search products"
              value={search}
              onChange={(text) => {
                setSearch(text);
                // The old page may be past the end of what matches now.
                if (page > 1) {
                  void navigate({
                    search: (prev) => ({ ...prev, page: undefined }),
                    replace: true,
                  });
                }
              }}
            />
            <FormField label="Category">
              {(control) => (
                <NativeSelect
                  {...control}
                  value={category === undefined ? '' : String(category)}
                  onChange={(event) => {
                    const { value } = event.target;
                    void navigate({
                      search: { category: value === '' ? undefined : Number(value) },
                      replace: true,
                    });
                  }}
                >
                  <NativeSelectOption value="">All categories</NativeSelectOption>
                  {paths.map(({ id, path }) => (
                    <NativeSelectOption key={id} value={String(id)}>
                      {path}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
            </FormField>
          </Filters>
          <ProductTable
            products={shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
            total={shown.length}
            filtered={filtered}
            categoryPath={(id) => paths.find((each) => each.id === id)?.path ?? 'Unknown category'}
          />
        </>
      )}
    </section>
  );
}

interface ProductTableProps {
  /** The products on this page. */
  products: ProductResponse[];
  /** Products that match the filters, on all pages. */
  total: number;
  filtered: boolean;
  categoryPath: (categoryId: number) => string;
}

function ProductTable({ products, total, filtered, categoryPath }: ProductTableProps) {
  const { page = 1 } = Route.useSearch();
  const queryClient = useQueryClient();

  if (products.length === 0) {
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        {total === 0 ? (
          filtered && 'No products match these filters.'
        ) : (
          <>
            This page is past the end of the list.{' '}
            <Link
              to="."
              search={(prev) => ({ ...prev, page: undefined })}
              className="underline underline-offset-4"
            >
              Go to the first page
            </Link>
          </>
        )}
      </p>
    );
  }

  return (
    <>
      <Table className="mt-6">
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Package</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((product) => {
            const size = `${plainNumber(product.package_size)} ${product.unit}`.trim();
            const what = productLabel(product);
            return (
              <TableRow key={product.id}>
                <TableCell className="align-top whitespace-normal">
                  <div className="font-medium">{product.name}</div>
                  {product.barcode !== null && (
                    <div className="text-sm text-muted-foreground tabular-nums">
                      Barcode {product.barcode}
                    </div>
                  )}
                  {product.note && (
                    <div className="text-sm whitespace-pre-line text-muted-foreground">
                      {product.note}
                    </div>
                  )}
                </TableCell>
                <TableCell className="align-top whitespace-normal">
                  {categoryPath(product.product_category_id)}
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">{size}</TableCell>
                <TableCell className="w-0 py-1 align-top">
                  <div className="flex justify-end gap-1">
                    <ProductDialog
                      product={product}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Edit ${what}`}>
                          <PencilIcon />
                        </Button>
                      }
                    />
                    <ConfirmDelete
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Delete ${what}`}>
                          <Trash2Icon />
                        </Button>
                      }
                      title={`Delete ${what}?`}
                      description="Only a product that no expense has bought can be deleted."
                      onConfirm={async () => {
                        await deleteProduct({
                          path: { product_id: product.id },
                          throwOnError: true,
                        });
                        await invalidate(queryClient, PRODUCT_QUERIES);
                      }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pager
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        label="Pages of products"
        previousLabel="Previous"
        nextLabel="Next"
      />
    </>
  );
}
