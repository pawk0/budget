import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Ref } from 'react';

import { getProductsOptions, getShopsOptions } from '@/api/@tanstack/react-query.gen';
import { Combobox, type ComboboxOption } from '@/components/combobox';
import type { ControlProps } from '@/components/form-field';
import { useDebounced } from '@/lib/debounce';
import { productLabel } from '@/lib/products';

/** How many shops or products the API is asked for to suggest. */
export const SUGGESTIONS = 8;

interface PickerProps {
  control: ControlProps;
  /** The chosen one's name, or the text typed. */
  value: string;
  onType: (text: string) => void;
  onChoose: (option: ComboboxOption) => void;
  onBlur: () => void;
  ref?: Ref<HTMLInputElement>;
}

/** Picks one of the user's shops by name, or names a new one. */
export function ShopPicker(props: PickerProps) {
  const q = useSearchText(props.value);
  // The last suggestions stay on screen until the next arrive.
  const { data: shops = [] } = useQuery({
    ...getShopsOptions({ query: { q, limit: SUGGESTIONS } }),
    placeholderData: keepPreviousData,
  });
  return (
    <Combobox
      {...props}
      options={shops.map(({ id, name }) => ({ id, label: name }))}
      newLabel={(text) => `New shop “${text}”`}
    />
  );
}

/**
 * Picks one of the user's products by name or barcode, or names a new one unless `existingOnly`.
 */
export function ProductPicker({
  existingOnly = false,
  ...props
}: PickerProps & { existingOnly?: boolean }) {
  const q = useSearchText(props.value);
  const { data: products = [] } = useQuery({
    ...getProductsOptions({ query: { q, limit: SUGGESTIONS } }),
    placeholderData: keepPreviousData,
  });
  return (
    <Combobox
      {...props}
      options={products.map((product) => ({ id: product.id, label: productLabel(product) }))}
      newLabel={existingOnly ? undefined : (text) => `New product “${text}”`}
    />
  );
}

/** What to search for once the user pauses typing; nothing, for the first suggestions by name. */
function useSearchText(text: string): string | undefined {
  const q = useDebounced(text.trim());
  return q === '' ? undefined : q;
}
