import { useMutation } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';

interface ConfirmDeleteProps {
  /** The button that asks for the confirmation. */
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  /** Deletes the thing; the dialog stays open until it is done, and says why if it failed. */
  onConfirm: () => Promise<unknown>;
}

/** Asks before deleting something, and shows the API's reason when it refuses, e.g. "still in use". */
export function ConfirmDelete({ trigger, title, description, onConfirm }: ConfirmDeleteProps) {
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: onConfirm,
    onSuccess: () => {
      setOpen(false);
    },
  });

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        remove.reset();
      }}
    >
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(remove.error)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {/* Not an AlertDialogAction, which would close the dialog before the API answers. */}
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate();
            }}
          >
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
