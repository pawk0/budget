import { expect, test } from 'vitest';

import { categoryPaths } from '@/lib/categories';

function category(id: number, name: string, parent_id: number | null = null) {
  return { id, name, parent_id };
}

test('lists each category under its parent, siblings by name', () => {
  const paths = categoryPaths([
    category(1, 'Salary'),
    category(2, 'Gifts'),
    category(3, 'Bonus', 1),
    category(4, 'Base pay', 1),
    category(5, 'Yearly', 3),
  ]);

  expect(paths).toEqual([
    { id: 2, path: 'Gifts' },
    { id: 1, path: 'Salary' },
    { id: 4, path: 'Salary › Base pay' },
    { id: 3, path: 'Salary › Bonus' },
    { id: 5, path: 'Salary › Bonus › Yearly' },
  ]);
});

test('a category whose parent is missing is listed at the top', () => {
  expect(categoryPaths([category(3, 'Bonus', 1)])).toEqual([{ id: 3, path: 'Bonus' }]);
});
