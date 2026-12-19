import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { ConfirmDelete } from '@/components/confirm-delete';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { NameAndNoteSchema } from '@/components/settings/name-note-dialog';
import { errorMessage } from '@/lib/api';
import { categoryAndBelow, type CategoryNode, categoryPaths, categoryTree } from '@/lib/categories';
import { describeIssue } from '@/lib/validation';

/** A category of incomes or of products: they nest, each under at most one parent. */
export interface Category {
  id: number;
  name: string;
  note: string;
  parent_id: number | null;
}

/** What a category is created or replaced with. */
export interface CategoryBody {
  name: string;
  note: string;
  parent_id: number | null;
}

/** How the screens reach the categories of one kind, and what they call them. */
export interface CategoryKind {
  /** What one is called, in lower case: "income category". */
  noun: string;
  /** The API's schema of a new one, such as `zIncomeCategoryCreate`, whose checks the form makes. */
  schema: NameAndNoteSchema;
  nameHint: string;
  /** When the API refuses to delete one, to say before the user tries. */
  deleteRule: string;
  /** Each of these saves, and refreshes what shows the categories once it has. */
  create: (body: CategoryBody) => Promise<unknown>;
  update: (id: number, body: CategoryBody) => Promise<unknown>;
  remove: (id: number) => Promise<unknown>;
}

interface CategoryTreeViewProps {
  kind: CategoryKind;
  /** All of the user's categories of the kind. */
  categories: readonly Category[];
  /** What the tree is of, for the list's name: "Income categories". */
  label: string;
  /** A category's name as the list shows it, e.g. a link to what is in it. */
  renderName?: (category: Category) => ReactNode;
}

/** The categories, each under its parent, with buttons to add one below, edit and delete each. */
export function CategoryTreeView({
  kind,
  categories,
  label,
  renderName = ({ name }) => name,
}: CategoryTreeViewProps) {
  const level = (nodes: CategoryNode<Category>[], top: boolean): ReactNode => (
    <ul aria-label={top ? label : undefined} className={top ? 'mt-6' : 'ml-6 border-l pl-4'}>
      {nodes.map(({ category, children }) => (
        <li key={category.id}>
          <div className="flex items-center justify-between gap-4 border-b py-1.5">
            <div className="min-w-0">
              <div className="font-medium">{renderName(category)}</div>
              {category.note && (
                <p className="text-sm whitespace-pre-line text-muted-foreground">{category.note}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              <CategoryDialog
                kind={kind}
                categories={categories}
                parentId={category.id}
                trigger={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Add a category under ${category.name}`}
                  >
                    <PlusIcon />
                  </Button>
                }
              />
              <CategoryDialog
                kind={kind}
                categories={categories}
                category={category}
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
                description={kind.deleteRule}
                onConfirm={() => kind.remove(category.id)}
              />
            </div>
          </div>
          {children.length > 0 && level(children, false)}
        </li>
      ))}
    </ul>
  );

  return level(categoryTree(categories), true);
}

interface CategoryDialogProps {
  kind: CategoryKind;
  /** All of the user's categories of the kind, to choose the parent from. */
  categories: readonly Category[];
  /** The category to edit; without one, the dialog creates a category. */
  category?: Category;
  /** The parent a new category starts under; at the top level without one. */
  parentId?: number;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Creates or edits a category, and moves it under another. */
export function CategoryDialog({ kind, trigger, ...form }: CategoryDialogProps) {
  const [open, setOpen] = useState(false);
  const noun = kind.noun.charAt(0).toUpperCase() + kind.noun.slice(1);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{form.category ? `Edit ${kind.noun}` : `New ${kind.noun}`}</DialogTitle>
          <DialogDescription>
            {noun} names are unique; one can be under another, as Bonus under Salary.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <CategoryForm
          kind={kind}
          {...form}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The parent select's value for no parent: a category at the top level. */
const TOP_LEVEL = '';

interface CategoryFormValues {
  name: string;
  /** The parent's id, or TOP_LEVEL. */
  parent: string;
  note: string;
}

type CategoryFormProps = Omit<CategoryDialogProps, 'trigger'> & { onSaved: () => void };

function CategoryForm({ kind, categories, category, parentId, onSaved }: CategoryFormProps) {
  // A category cannot go under itself, nor under one below it.
  const excluded = category ? categoryAndBelow(categories, category.id) : new Set<number>();
  const parents = categoryPaths(categories).filter(({ id }) => !excluded.has(id));
  const startParent = category ? category.parent_id : (parentId ?? null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(
      z.object({
        name: kind.schema.shape.name,
        parent: z.string(),
        // Required here, as the field is always there; the API allows leaving it out.
        note: kind.schema.shape.note.unwrap().unwrap(),
      }),
      { error: describeIssue },
    ),
    defaultValues: {
      name: category?.name ?? '',
      parent: startParent === null ? TOP_LEVEL : String(startParent),
      note: category?.note ?? '',
    },
  });
  const save = useMutation({
    mutationFn: async ({ name, parent, note }: CategoryFormValues) => {
      const body = { name, note, parent_id: parent === TOP_LEVEL ? null : Number(parent) };
      await (category ? kind.update(category.id, body) : kind.create(body));
    },
    onSuccess: onSaved,
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        void handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <FormField label="Name" hint={kind.nameHint} error={errors.name?.message}>
        {(controlProps) => <Input {...controlProps} {...register('name')} />}
      </FormField>
      <FormField label="Under" error={errors.parent?.message}>
        {(controlProps) => (
          <Controller
            control={control}
            name="parent"
            render={({ field }) => (
              <NativeSelect {...controlProps} {...field}>
                <NativeSelectOption value={TOP_LEVEL}>
                  Nothing – at the top level
                </NativeSelectOption>
                {parents.map(({ id, path }) => (
                  <NativeSelectOption key={id} value={String(id)}>
                    {path}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          />
        )}
      </FormField>
      <FormField label="Note" error={errors.note?.message}>
        {(controlProps) => <Textarea {...controlProps} {...register('note')} />}
      </FormField>
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={save.isPending}>
          {category ? 'Save' : 'Create category'}
        </Button>
      </DialogFooter>
    </form>
  );
}
