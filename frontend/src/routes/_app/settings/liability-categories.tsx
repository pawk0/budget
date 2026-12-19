import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';

import { getLiabilityCategoriesOptions } from '@/api/@tanstack/react-query.gen';
import {
  createLiabilityCategory,
  deleteLiabilityCategory,
  updateLiabilityCategory,
} from '@/api/sdk.gen';
import { zLiabilityCategoryCreate } from '@/api/zod.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
import { type NameAndNote, NameNoteDialog } from '@/components/settings/name-note-dialog';
import { Button } from '@/components/ui/button';
import { invalidate, LIABILITY_CATEGORY_QUERIES } from '@/lib/queries';
import { byName } from '@/lib/sort';

export const Route = createFileRoute('/_app/settings/liability-categories')({
  // As in the _app loader: cached data where there is any.
  loader: ({ context: { queryClient } }) =>
    queryClient.query({ ...getLiabilityCategoriesOptions(), staleTime: 'static' }),
  component: LiabilityCategoriesPage,
});

const DESCRIPTION = 'The kinds of debt you pay off, such as Mortgage or Hire purchase.';

function LiabilityCategoriesPage() {
  const queryClient = useQueryClient();
  const { data: categories } = useSuspenseQuery({
    ...getLiabilityCategoriesOptions(),
    select: (data) => data.toSorted(byName),
  });
  const refresh = () => invalidate(queryClient, LIABILITY_CATEGORY_QUERIES);

  async function create(body: NameAndNote) {
    await createLiabilityCategory({ body, throwOnError: true });
    await refresh();
  }

  return (
    <section aria-labelledby="liability-categories">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="liability-categories" className="text-2xl font-semibold">
          Liability categories
        </h1>
        <NameNoteDialog
          title="New liability category"
          description={DESCRIPTION}
          schema={zLiabilityCategoryCreate}
          submitLabel="Create category"
          onSave={create}
          trigger={<Button>New category</Button>}
        />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{DESCRIPTION}</p>

      {categories.length === 0 ? (
        <EmptyState title="No liability categories yet">
          Add one, such as Mortgage, Car loan or Hire purchase.
        </EmptyState>
      ) : (
        <ul aria-label="Liability categories" className="mt-6 divide-y border-y">
          {categories.map((category) => (
            <li key={category.id} className="flex items-center justify-between gap-4 py-1.5">
              <div className="min-w-0">
                <div className="font-medium">{category.name}</div>
                {category.note && (
                  <p className="text-sm whitespace-pre-line text-muted-foreground">
                    {category.note}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-1">
                <NameNoteDialog
                  title="Edit liability category"
                  description={DESCRIPTION}
                  schema={zLiabilityCategoryCreate}
                  initial={category}
                  submitLabel="Save"
                  onSave={async (body) => {
                    await updateLiabilityCategory({
                      path: { category_id: category.id },
                      body,
                      throwOnError: true,
                    });
                    await refresh();
                  }}
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Edit ${category.name}`}>
                      <PencilIcon />
                    </Button>
                  }
                />
                <ConfirmDelete
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Delete ${category.name}`}>
                      <Trash2Icon />
                    </Button>
                  }
                  title={`Delete ${category.name}?`}
                  description="Only a category without liabilities can be deleted."
                  onConfirm={async () => {
                    await deleteLiabilityCategory({
                      path: { category_id: category.id },
                      throwOnError: true,
                    });
                    await refresh();
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
