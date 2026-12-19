import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useForm } from 'react-hook-form';

import { createAccountGroup, updateAccountGroup } from '@/api/sdk.gen';
import type { AccountGroupCreate, AccountGroupResponse } from '@/api/types.gen';
import { zAccountGroupCreate } from '@/api/zod.gen';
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
import { ACCOUNT_GROUP_QUERIES, invalidate } from '@/lib/queries';
import { describeIssue } from '@/lib/validation';

interface GroupDialogProps {
  /** The group to edit; without one, the dialog creates a group. */
  group?: AccountGroupResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Creates or edits an account group. */
export function GroupDialog({ group, trigger }: GroupDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{group ? 'Edit group' : 'New group'}</DialogTitle>
          <DialogDescription>
            Groups gather accounts, such as Banks, Cash or Loans.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <GroupForm
          group={group}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

interface GroupFormProps {
  group: AccountGroupResponse | undefined;
  onSaved: () => void;
}

function GroupForm({ group, onSaved }: GroupFormProps) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(zAccountGroupCreate, { error: describeIssue }),
    defaultValues: { name: group?.name ?? '', note: group?.note ?? '' },
  });
  const save = useMutation({
    mutationFn: async (body: AccountGroupCreate) => {
      const { data } = group
        ? await updateAccountGroup({ path: { group_id: group.id }, body, throwOnError: true })
        : await createAccountGroup({ body, throwOnError: true });
      return data;
    },
    // The list shows the change by the time the dialog closes.
    onSuccess: async () => {
      await invalidate(queryClient, ACCOUNT_GROUP_QUERIES);
      onSaved();
    },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        void handleSubmit((body) => {
          save.mutate(body);
        })(event);
      }}
    >
      <FormField label="Name" error={errors.name?.message}>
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
          {group ? 'Save' : 'Create group'}
        </Button>
      </DialogFooter>
    </form>
  );
}
