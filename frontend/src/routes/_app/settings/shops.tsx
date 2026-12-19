import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';

import { getShopsOptions } from '@/api/@tanstack/react-query.gen';
import { createShop, deleteShop, updateShop } from '@/api/sdk.gen';
import type { ShopResponse } from '@/api/types.gen';
import { zShopCreate } from '@/api/zod.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
import { Filters, SearchFilter } from '@/components/filters';
import { type NameAndNote, NameNoteDialog } from '@/components/settings/name-note-dialog';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { contains } from '@/lib/products';
import { invalidate, SHOP_QUERIES } from '@/lib/queries';

export const Route = createFileRoute('/_app/settings/shops')({
  // As in the _app loader: cached data where there is any.
  loader: ({ context: { queryClient } }) =>
    queryClient.query({ ...getShopsOptions(), staleTime: 'static' }),
  component: ShopsPage,
});

const DESCRIPTION = 'Where you buy things; each expense is at one shop.';

function ShopsPage() {
  const queryClient = useQueryClient();
  // The API lists them by name.
  const { data: shops } = useSuspenseQuery(getShopsOptions());
  const [search, setSearch] = useState('');
  const shown = shops.filter(({ name }) => contains(name, search));

  async function create(body: NameAndNote) {
    await createShop({ body, throwOnError: true });
    await invalidate(queryClient, SHOP_QUERIES);
  }

  return (
    <section aria-labelledby="shops">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="shops" className="text-2xl font-semibold">
          Shops
        </h1>
        <NameNoteDialog
          title="New shop"
          description={DESCRIPTION}
          schema={zShopCreate}
          submitLabel="Create shop"
          onSave={create}
          trigger={<Button>New shop</Button>}
        />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {DESCRIPTION} The expense form adds the shops it is given a new name for.
      </p>

      {shops.length === 0 ? (
        <EmptyState title="No shops yet">
          Add the shops you buy at, or name a new one when you record an expense.
        </EmptyState>
      ) : (
        <>
          <Filters>
            <SearchFilter label="Search shops" value={search} onChange={setSearch} />
          </Filters>
          {shown.length === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">No shops match “{search.trim()}”.</p>
          ) : (
            <ShopTable shops={shown} />
          )}
        </>
      )}
    </section>
  );
}

function ShopTable({ shops }: { shops: ShopResponse[] }) {
  const queryClient = useQueryClient();

  return (
    <Table className="mt-6">
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Note</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {shops.map((shop) => (
          <TableRow key={shop.id}>
            <TableCell className="align-top">
              <Link
                to="/expenses"
                search={{ shop: shop.id }}
                className="font-medium underline-offset-4 hover:underline"
              >
                {shop.name}
              </Link>
            </TableCell>
            <TableCell className="align-top whitespace-pre-line text-muted-foreground">
              {shop.note}
            </TableCell>
            <TableCell className="w-0 py-1 align-top">
              <div className="flex justify-end gap-1">
                <NameNoteDialog
                  title="Edit shop"
                  description={DESCRIPTION}
                  schema={zShopCreate}
                  initial={shop}
                  submitLabel="Save"
                  onSave={async (body) => {
                    await updateShop({ path: { shop_id: shop.id }, body, throwOnError: true });
                    // Expenses show the shop's name, which they look up with the shops.
                    await invalidate(queryClient, SHOP_QUERIES);
                  }}
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Edit ${shop.name}`}>
                      <PencilIcon />
                    </Button>
                  }
                />
                <ConfirmDelete
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Delete ${shop.name}`}>
                      <Trash2Icon />
                    </Button>
                  }
                  title={`Delete ${shop.name}?`}
                  description="Only a shop without expenses can be deleted."
                  onConfirm={async () => {
                    await deleteShop({ path: { shop_id: shop.id }, throwOnError: true });
                    await invalidate(queryClient, SHOP_QUERIES);
                  }}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
