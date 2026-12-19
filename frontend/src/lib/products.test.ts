import { describe, expect, test } from 'vitest';

import { contains, productLabel, sameName } from '@/lib/products';

describe('productLabel', () => {
  test('names a product with the size of its package', () => {
    expect(productLabel({ name: 'Milk', package_size: '1.5000', unit: 'L' })).toBe('Milk, 1.5 L');
    expect(productLabel({ name: 'Eggs', package_size: '10.0000', unit: 'pcs' })).toBe(
      'Eggs, 10 pcs',
    );
  });

  test('a package of one is its unit alone, and no unit leaves the size', () => {
    expect(productLabel({ name: 'Bread', package_size: '1.0000', unit: 'pcs' })).toBe('Bread, pcs');
    expect(productLabel({ name: 'Gift', package_size: '1.0000', unit: '' })).toBe('Gift');
    expect(productLabel({ name: 'Nails', package_size: '50.0000', unit: '' })).toBe('Nails, 50');
  });
});

describe('sameName', () => {
  test('ignores the case of letters, Polish ones too, and spaces around', () => {
    expect(sameName(' żabka', 'Żabka ')).toBe(true);
    expect(sameName('Lidl', 'Lidl Express')).toBe(false);
  });
});

describe('contains', () => {
  test('finds a part of a name in any case, ignoring spaces around the part', () => {
    expect(contains('Żabka Nano', ' żab')).toBe(true);
    expect(contains('Lidl', 'Aldi')).toBe(false);
    expect(contains('Lidl', '')).toBe(true);
  });
});
