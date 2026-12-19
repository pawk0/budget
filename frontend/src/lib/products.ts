import type { ProductResponse } from '@/api/types.gen';
import { plainNumber } from '@/lib/money';

/**
 * A product as the user picks it: its name, with the size of its package, as products of one name
 * differ by it ("Milk, 1.5 L", "Milk, 0.5 L"). One of a unit is just the unit ("Bread, pcs").
 */
export function productLabel({
  name,
  package_size,
  unit,
}: Pick<ProductResponse, 'name' | 'package_size' | 'unit'>): string {
  const size = plainNumber(package_size);
  const amount = size === '1' ? unit : `${size} ${unit}`.trim();
  return amount === '' ? name : `${name}, ${amount}`;
}

/** Whether two names are the same, whatever the case of their letters: "żabka" is "Żabka". */
export function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

/** Whether `text` has `part` in it, whatever the case of their letters; any text has "" in it. */
export function contains(text: string, part: string): boolean {
  return text.toLocaleLowerCase().includes(part.trim().toLocaleLowerCase());
}
