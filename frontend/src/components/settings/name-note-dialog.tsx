import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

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
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/lib/api';
import { describeIssue } from '@/lib/validation';

/** What a shop, a tag or a liability category is made of. */
export interface NameAndNote {
  name: string;
  note: string;
}

/** The API's schema of a new one, such as `zShopCreate`, whose checks of these the form makes. */
export interface NameAndNoteSchema {
  shape: { name: z.ZodString; note: z.ZodDefault<z.ZodOptional<z.ZodString>> };
}

interface NameNoteDialogProps {
  /** The dialog's title, "New shop" or "Edit shop". */
  title: string;
  description: string;
  schema: NameAndNoteSchema;
  /** What it is now, when editing. */
  initial?: NameAndNote;
  nameHint?: string;
  submitLabel: string;
  /** Saves it, and refreshes what shows it; the dialog closes once it is done. */
  onSave: (values: NameAndNote) => Promise<unknown>;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Creates or edits something that has only a name and a note. */
export function NameNoteDialog({ title, description, trigger, ...form }: NameNoteDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <NameNoteForm
          {...form}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

type NameNoteFormProps = Pick<
  NameNoteDialogProps,
  'schema' | 'initial' | 'nameHint' | 'submitLabel' | 'onSave'
> & { onSaved: () => void };

function NameNoteForm({
  schema,
  initial,
  nameHint,
  submitLabel,
  onSave,
  onSaved,
}: NameNoteFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NameAndNote>({
    // The note is required here, as the field is always there; the API allows leaving it out.
    resolver: zodResolver(
      z.object({ name: schema.shape.name, note: schema.shape.note.unwrap().unwrap() }),
      { error: describeIssue },
    ),
    defaultValues: { name: initial?.name ?? '', note: initial?.note ?? '' },
  });
  const save = useMutation({ mutationFn: onSave, onSuccess: onSaved });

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
      <FormField label="Name" hint={nameHint} error={errors.name?.message}>
        {(control) => <Input {...control} {...register('name')} />}
      </FormField>
      <FormField label="Note" error={errors.note?.message}>
        {(control) => <Textarea {...control} {...register('note')} />}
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
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
