import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { updateCurrencyRates } from '@/api/sdk.gen';
import type { CurrencyResponse } from '@/api/types.gen';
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
import { errorMessage } from '@/lib/api';
import { today } from '@/lib/dates';
import { parseRate, plainNumber } from '@/lib/money';
import { invalidateAll } from '@/lib/queries';
import { describeIssue, zDayInput, zOptionalRateInput } from '@/lib/validation';

interface RatesDialogProps {
  /** The user's base currency, which rates are in. */
  base: CurrencyResponse;
  /** The currencies to enter rates of: neither the base currency nor a custom one. */
  currencies: readonly CurrencyResponse[];
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Enters the rates of some currencies on a day, such as those a bank published. */
export function RatesDialog({ trigger, ...form }: RatesDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Enter exchange rates</DialogTitle>
          <DialogDescription>
            Fill in the rates you have. Each applies from its day until the next rate; one entered
            for a day that has a rate already replaces it.
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <RatesForm
          {...form}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

interface RatesFormValues {
  date: string;
  /** The rate typed for each currency, by its ISO code; "" for none. */
  rates: Record<string, string>;
}

const ratesSchema = z.object({
  date: zDayInput.refine((day) => day <= today(), 'Not after today'),
  rates: z.record(z.string(), zOptionalRateInput),
});

type RatesFormProps = Omit<RatesDialogProps, 'trigger'> & { onSaved: () => void };

function RatesForm({ base, currencies, onSaved }: RatesFormProps) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RatesFormValues>({
    resolver: zodResolver(ratesSchema, { error: describeIssue }),
    defaultValues: {
      date: today(),
      rates: Object.fromEntries(currencies.map(({ iso_code }) => [iso_code, ''])),
    },
  });
  const save = useMutation({
    mutationFn: async ({ date, updates }: { date: string; updates: [string, string][] }) => {
      await updateCurrencyRates({
        body: {
          rate_date: date,
          updates: updates.map(([isoCode, rate]) => ({
            iso_code: isoCode,
            exchange_rate: parseRate(rate),
          })),
        },
        throwOnError: true,
      });
    },
    // A rate changes every amount converted with it.
    onSuccess: async () => {
      await invalidateAll(queryClient);
      onSaved();
    },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        void handleSubmit(({ date, rates }) => {
          const updates = Object.entries(rates).filter(([, rate]) => rate.trim() !== '');
          if (updates.length === 0) {
            setError('root', { message: 'Enter at least one rate.' });
            return;
          }
          save.mutate({ date, updates });
        })(event);
      }}
    >
      <FormField label="Date" error={errors.date?.message}>
        {(controlProps) => (
          <Input type="date" max={today()} {...controlProps} {...register('date')} />
        )}
      </FormField>
      {currencies.map(({ id, iso_code, exchange_rate }) => (
        <FormField
          key={id}
          label={`${iso_code} in ${base.iso_code}`}
          hint={`Latest: ${plainNumber(exchange_rate)}`}
          error={errors.rates?.[iso_code]?.message}
        >
          {(controlProps) => (
            <Input
              inputMode="decimal"
              autoComplete="off"
              {...controlProps}
              {...register(`rates.${iso_code}`)}
            />
          )}
        </FormField>
      ))}
      {(errors.root ?? save.error) && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root?.message ?? errorMessage(save.error)}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={save.isPending}>
          Save rates
        </Button>
      </DialogFooter>
    </form>
  );
}
