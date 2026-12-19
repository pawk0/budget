import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { Fragment } from 'react';

import { getTagsOptions } from '@/api/@tanstack/react-query.gen';
import { createTag, deleteTag, updateTag } from '@/api/sdk.gen';
import type { TagResponse } from '@/api/types.gen';
import { zTagCreate } from '@/api/zod.gen';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EmptyState } from '@/components/empty-state';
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
import { invalidate, type Operation, TAG_QUERIES } from '@/lib/queries';
import { byName } from '@/lib/sort';

export const Route = createFileRoute('/_app/settings/tags')({
  // As in the _app loader: cached data where there is any.
  loader: ({ context: { queryClient } }) =>
    queryClient.query({ ...getTagsOptions(), staleTime: 'static' }),
  component: TagsPage,
});

const DESCRIPTION = 'Labels for incomes, expenses and transfers, such as Holiday or Car.';

/** What changes with a tag: the tags, and the transactions that show them. */
const TAGGED_QUERIES: readonly Operation[] = [
  ...TAG_QUERIES,
  'getIncomes',
  'getIncome',
  'getExpenses',
  'getExpense',
  'getTransfers',
  'getTransfer',
];

function TagsPage() {
  const queryClient = useQueryClient();
  const { data: tags } = useSuspenseQuery({
    ...getTagsOptions(),
    select: (data) => data.toSorted(byName),
  });

  async function create(body: NameAndNote) {
    await createTag({ body, throwOnError: true });
    await invalidate(queryClient, TAG_QUERIES);
  }

  return (
    <section aria-labelledby="tags">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="tags" className="text-2xl font-semibold">
          Tags
        </h1>
        <NameNoteDialog
          title="New tag"
          description={DESCRIPTION}
          schema={zTagCreate}
          submitLabel="Create tag"
          onSave={create}
          trigger={<Button>New tag</Button>}
        />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {DESCRIPTION} Each can have any number of them.
      </p>

      {tags.length === 0 ? (
        <EmptyState title="No tags yet">
          Add a tag here, or name a new one when you record an income, expense or transfer.
        </EmptyState>
      ) : (
        <TagTable tags={tags} />
      )}
    </section>
  );
}

function TagTable({ tags }: { tags: TagResponse[] }) {
  const queryClient = useQueryClient();

  return (
    <Table className="mt-6">
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Note</TableHead>
          <TableHead>Used on</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tags.map((tag) => (
          <TableRow key={tag.id}>
            <TableCell className="align-top font-medium">{tag.name}</TableCell>
            <TableCell className="align-top whitespace-pre-line text-muted-foreground">
              {tag.note}
            </TableCell>
            <TableCell className="align-top">
              <Usage tag={tag} />
            </TableCell>
            <TableCell className="w-0 py-1 align-top">
              <div className="flex justify-end gap-1">
                <NameNoteDialog
                  title="Edit tag"
                  description={DESCRIPTION}
                  schema={zTagCreate}
                  initial={tag}
                  submitLabel="Save"
                  onSave={async (body) => {
                    await updateTag({ path: { tag_id: tag.id }, body, throwOnError: true });
                    await invalidate(queryClient, TAG_QUERIES);
                  }}
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Edit ${tag.name}`}>
                      <PencilIcon />
                    </Button>
                  }
                />
                <ConfirmDelete
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Delete ${tag.name}`}>
                      <Trash2Icon />
                    </Button>
                  }
                  title={`Delete ${tag.name}?`}
                  description={
                    usageCount(tag) === 0
                      ? 'Nothing has this tag yet.'
                      : `It is on ${usage(tag)}, which keep everything else.`
                  }
                  onConfirm={async () => {
                    await deleteTag({ path: { tag_id: tag.id }, throwOnError: true });
                    await invalidate(queryClient, TAGGED_QUERIES);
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

function usageCount(tag: TagResponse): number {
  return tag.income_ids.length + tag.expense_ids.length + tag.transfer_ids.length;
}

/** What has the tag, each kind a list of its own: "1 income, 2 expenses". */
function usageParts(tag: TagResponse) {
  const parts = [
    { to: '/incomes', count: tag.income_ids.length, one: 'income', many: 'incomes' },
    { to: '/expenses', count: tag.expense_ids.length, one: 'expense', many: 'expenses' },
    { to: '/transfers', count: tag.transfer_ids.length, one: 'transfer', many: 'transfers' },
  ] as const;
  return parts
    .filter(({ count }) => count > 0)
    .map(({ to, count, one, many }) => ({
      to,
      text: `${String(count)} ${count === 1 ? one : many}`,
    }));
}

/** What has the tag: "1 income, 2 expenses". */
function usage(tag: TagResponse): string {
  const parts = usageParts(tag);
  return parts.length === 0 ? 'Nothing yet' : parts.map(({ text }) => text).join(', ');
}

/** What has the tag, each kind a link to its list filtered by the tag. */
function Usage({ tag }: { tag: TagResponse }) {
  const parts = usageParts(tag);
  if (parts.length === 0) {
    return 'Nothing yet';
  }
  return parts.map(({ to, text }, index) => (
    <Fragment key={to}>
      {index > 0 && ', '}
      <Link to={to} search={{ tag: tag.id }} className="underline underline-offset-4">
        {text}
      </Link>
    </Fragment>
  ));
}
