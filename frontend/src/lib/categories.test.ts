import { expect, test } from 'vitest';

import { categoryAndBelow, categoryPaths, categoryTree } from '@/lib/categories';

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

test('the tree has each category under its parent, siblings by name', () => {
  const salary = category(1, 'Salary');
  const gifts = category(2, 'Gifts');
  const bonus = category(3, 'Bonus', 1);

  expect(categoryTree([salary, bonus, gifts])).toEqual([
    { category: gifts, children: [] },
    { category: salary, children: [{ category: bonus, children: [] }] },
  ]);
});

test('a category and those below it, at any depth, but not its parent or siblings', () => {
  const categories = [
    category(1, 'Salary'),
    category(2, 'Gifts'),
    category(3, 'Bonus', 1),
    category(4, 'Base pay', 1),
    category(5, 'Yearly', 3),
  ];

  expect(categoryAndBelow(categories, 3)).toEqual(new Set([3, 5]));
  expect(categoryAndBelow(categories, 1)).toEqual(new Set([1, 3, 4, 5]));
  expect(categoryAndBelow(categories, 2)).toEqual(new Set([2]));
});
