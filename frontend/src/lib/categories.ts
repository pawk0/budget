import { byName } from '@/lib/sort';

interface Category {
  id: number;
  name: string;
  parent_id: number | null;
}

/** A category with the names of the categories above it: "Salary › Bonus". */
export interface CategoryPath {
  id: number;
  path: string;
}

/**
 * The categories of a tree, each under its parent and siblings by name, as a select lists them.
 * A category whose parent is missing is listed at the top, so that none is left out.
 */
export function categoryPaths(categories: readonly Category[]): CategoryPath[] {
  const ids = new Set(categories.map(({ id }) => id));
  const children = new Map<number | null, Category[]>();
  for (const category of categories) {
    const parent =
      category.parent_id !== null && ids.has(category.parent_id) ? category.parent_id : null;
    children.set(parent, [...(children.get(parent) ?? []), category]);
  }

  const paths: CategoryPath[] = [];
  const visit = (parent: number | null, prefix: string) => {
    for (const category of (children.get(parent) ?? []).toSorted(byName)) {
      const path = `${prefix}${category.name}`;
      paths.push({ id: category.id, path });
      visit(category.id, `${path} › `);
    }
  };
  visit(null, '');
  return paths;
}
