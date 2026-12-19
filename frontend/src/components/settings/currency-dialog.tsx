import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useId, useState } from 'react';
import { Controller, type Resolver, useForm } from 'react-hook-form';
import { z } from 'zod';

import { createCurrency, updateCurrency } from '@/api/sdk.gen';
import type { CurrencyResponse, CurrencyUpdate } from '@/api/types.gen';
import { zCurrencyCreate } from '@/api/zod.gen';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/lib/api';
import { parseRate, plainNumber } from '@/lib/money';
import { invalidateAll } from '@/lib/queries';
import { describeIssue, zRateInput } from '@/lib/validation';

interface CurrencyDialogProps {
  /** The user's base currency, which rates are in. */
  base: CurrencyResponse;
  /** The currency to edit; without one, the dialog adds a currency. */
  currency?: CurrencyResponse;
  /** The button that opens the dialog. */
  trigger: ReactNode;
}

/** Adds a currency, with its rate today, or edits one; a changed rate applies from today. */
export function CurrencyDialog({ base, currency, trigger }: CurrencyDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{currency ? `Edit ${currency.iso_code}` : 'New currency'}</DialogTitle>
          <DialogDescription>
            {currency?.id === base.id
              ? 'Your base currency: totals are in it, and the rates of the others.'
              : `A currency you have money or pay in, with its rate in ${base.iso_code}.`}
          </DialogDescription>
        </DialogHeader>
        {/* The dialog's content is mounted anew each time it opens, so the form starts afresh. */}
        <CurrencyForm
          base={base}
          currency={currency}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

interface CurrencyFormValues {
  name: string;
  isoCode: string;
  isCustom: boolean;
  /** Units of the base currency per unit of this one; not asked for the base currency itself. */
  rate: string;
}

const currencySchema = z.object({
  name: zCurrencyCreate.shape.name,
  isoCode: zCurrencyCreate.shape.iso_code,
  isCustom: z.boolean(),
});

interface CurrencyFormProps {
  base: CurrencyResponse;
  currency: CurrencyResponse | undefined;
  onSaved: () => void;
}

function CurrencyForm({ base, currency, onSaved }: CurrencyFormProps) {
  const queryClient = useQueryClient();
  const customId = useId();
  const isBase = currency?.id === base.id;
  // The base currency's rate is 1 of itself, and it cannot be a custom one.
  const resolver: Resolver<CurrencyFormValues> = (values, context, options) =>
    zodResolver(currencySchema.extend({ rate: isBase ? z.string() : zRateInput }), {
      error: describeIssue,
    })(values, context, options);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CurrencyFormValues>({
    resolver,
    defaultValues: currency
      ? {
          name: currency.name,
          isoCode: currency.iso_code,
          isCustom: currency.is_custom,
          rate: isBase ? '' : plainNumber(currency.exchange_rate),
        }
      : { name: '', isoCode: '', isCustom: false, rate: '' },
  });

  const save = useMutation({
    mutationFn: async (values: CurrencyFormValues) => {
      const isoCode = values.isoCode.toUpperCase();
      if (!currency) {
        await createCurrency({
          body: {
            name: values.name,
            iso_code: isoCode,
            is_custom: values.isCustom,
            exchange_rate: parseRate(values.rate),
          },
          throwOnError: true,
        });
        return;
      }
      // Only what changed: the API refuses to rename a currency that incomes, expenses or accounts
      // are in, but takes a new rate for it.
      const body: CurrencyUpdate = {
        ...(values.name !== currency.name && { name: values.name }),
        ...(isoCode !== currency.iso_code && { iso_code: isoCode }),
        ...(values.isCustom !== currency.is_custom && { is_custom: values.isCustom }),
        ...(!isBase &&
          parseRate(values.rate) !== plainNumber(currency.exchange_rate) && {
            exchange_rate: parseRate(values.rate),
          }),
      };
      if (Object.keys(body).length > 0) {
        await updateCurrency({ path: { currency_id: currency.id }, body, throwOnError: true });
      }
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
        void handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <FormField label="Name" hint="Such as Euro." error={errors.name?.message}>
        {(controlProps) => <Input {...controlProps} {...register('name')} />}
      </FormField>
      <FormField
        label="ISO code"
        hint="Three letters, such as EUR."
        error={errors.isoCode?.message}
      >
        {(controlProps) => (
          <Input
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={3}
            className="w-24 uppercase"
            {...controlProps}
            {...register('isoCode')}
          />
        )}
      </FormField>
      {!isBase && (
        <>
          <FormField
            label={`Rate in ${base.iso_code}`}
            hint={`How many ${base.iso_code} one unit is worth${currency ? '; a new rate applies from today' : ''}.`}
            error={errors.rate?.message}
          >
            {(controlProps) => (
              <Input
                inputMode="decimal"
                autoComplete="off"
                {...controlProps}
                {...register('rate')}
              />
            )}
          </FormField>
          <Controller
            control={control}
            name="isCustom"
            render={({ field }) => (
              <div className="flex items-start gap-3">
                <Checkbox
                  id={customId}
                  ref={field.ref}
                  name={field.name}
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked === true);
                  }}
                  onBlur={field.onBlur}
                  aria-describedby={`${customId}-hint`}
                />
                <div className="grid gap-1">
                  <Label htmlFor={customId}>Custom currency</Label>
                  <p id={`${customId}-hint`} className="text-sm text-muted-foreground">
                    Your own unit, such as loyalty points, rather than a currency with official
                    rates. Its rate is set here, not with the others, and it cannot be the base.
                  </p>
                </div>
              </div>
            )}
          />
        </>
      )}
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
          {currency ? 'Save' : 'Add currency'}
        </Button>
      </DialogFooter>
    </form>
  );
}
