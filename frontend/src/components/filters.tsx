import { useSuspenseQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { getTagsOptions } from '@/api/@tanstack/react-query.gen';
import type { BankAccountResponse } from '@/api/types.gen';
import { AccountOptions } from '@/components/accounts/account-options';
import { FormField } from '@/components/form-field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { byName } from '@/lib/sort';

/** A row of filters above a list, which wraps on narrow screens. */
export function Filters({ children }: { children: ReactNode }) {
  return (
    <div role="search" aria-label="Filters" className="mt-6 flex flex-wrap items-end gap-4">
      {children}
    </div>
  );
}

interface AccountFilterProps {
  accounts: readonly BankAccountResponse[];
  value: number | undefined;
  onChange: (accountId: number | undefined) => void;
}

/** Filters by an account, any of the user's: a hidden one has its history too. */
export function AccountFilter({ accounts, value, onChange }: AccountFilterProps) {
  return (
    <FormField label="Account">
      {(control) => (
        <NativeSelect
          {...control}
          value={value === undefined ? '' : String(value)}
          onChange={(event) => {
            onChange(event.target.value === '' ? undefined : Number(event.target.value));
          }}
        >
          <NativeSelectOption value="">All accounts</NativeSelectOption>
          <AccountOptions accounts={accounts} />
        </NativeSelect>
      )}
    </FormField>
  );
}

interface IdFilterProps {
  label: string;
  /** The option for no filter: "All shops". */
  all: string;
  options: readonly { id: number; label: string }[];
  value: number | undefined;
  onChange: (id: number | undefined) => void;
}

/** Filters by one of a list of things, such as a shop. */
export function IdFilter({ label, all, options, value, onChange }: IdFilterProps) {
  return (
    <FormField label={label}>
      {(control) => (
        <NativeSelect
          {...control}
          value={value === undefined ? '' : String(value)}
          onChange={(event) => {
            const { value: id } = event.target;
            onChange(id === '' ? undefined : Number(id));
          }}
        >
          <NativeSelectOption value="">{all}</NativeSelectOption>
          {options.map(({ id, label: optionLabel }) => (
            <NativeSelectOption key={id} value={String(id)}>
              {optionLabel}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </FormField>
  );
}

interface TagFilterProps {
  value: number | undefined;
  onChange: (tagId: number | undefined) => void;
}

/** Filters by a tag, if the user has any. */
export function TagFilter({ value, onChange }: TagFilterProps) {
  const { data: tags } = useSuspenseQuery({
    ...getTagsOptions(),
    select: (data) => data.toSorted(byName),
  });
  if (tags.length === 0 && value === undefined) {
    return null;
  }
  return (
    <IdFilter
      label="Tag"
      all="All tags"
      options={tags.map(({ id, name }) => ({ id, label: name }))}
      value={value}
      onChange={onChange}
    />
  );
}

interface DayFilterProps {
  label: string;
  value: string | undefined;
  /** The earliest and latest day it can be, to keep a range the right way round. */
  min?: string | undefined;
  max?: string | undefined;
  onChange: (day: string | undefined) => void;
}

/** Filters by a day, one end of a date range. */
export function DayFilter({ label, value, min, max, onChange }: DayFilterProps) {
  return (
    <FormField label={label}>
      {(control) => (
        <Input
          {...control}
          type="date"
          className="w-auto"
          value={value ?? ''}
          min={min}
          max={max}
          onChange={(event) => {
            // A date input holds "" until a whole day is entered.
            onChange(event.target.value === '' ? undefined : event.target.value);
          }}
        />
      )}
    </FormField>
  );
}

interface SearchFilterProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
}

/** Filters by text that a name contains, as the user types it. */
export function SearchFilter({ label, value, onChange }: SearchFilterProps) {
  return (
    <FormField label={label}>
      {(control) => (
        <Input
          {...control}
          type="search"
          autoComplete="off"
          className="w-64"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </FormField>
  );
}
