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

/** A category of a tree, with the categories right below it. */
export interface CategoryNode<C extends Category> {
  category: C;
  children: CategoryNode<C>[];
}

/**
 * The categories as a tree: those at the top, each with those below it, siblings by name. A category
 * whose parent is missing is put at the top, so that none is left out.
 */
export function categoryTree<C extends Category>(categories: readonly C[]): CategoryNode<C>[] {
  const ids = new Set(categories.map(({ id }) => id));
  const children = new Map<number | null, C[]>();
  for (const category of categories) {
    const parent =
      category.parent_id !== null && ids.has(category.parent_id) ? category.parent_id : null;
    children.set(parent, [...(children.get(parent) ?? []), category]);
  }

  // A cycle of parents, which the API refuses, would leave its categories out rather than loop.
  const below = (parent: number | null): CategoryNode<C>[] =>
    (children.get(parent) ?? [])
      .toSorted(byName)
      .map((category) => ({ category, children: below(category.id) }));
  return below(null);
}

/** The categories of a tree, each under its parent and siblings by name, as a select lists them. */
export function categoryPaths(categories: readonly Category[]): CategoryPath[] {
  const paths: CategoryPath[] = [];
  const visit = (nodes: CategoryNode<Category>[], prefix: string) => {
    for (const { category, children } of nodes) {
      const path = `${prefix}${category.name}`;
      paths.push({ id: category.id, path });
      visit(children, `${path} › `);
    }
  };
  visit(categoryTree(categories), '');
  return paths;
}

/** The ids of the category `id` and of every category below it: those it cannot be moved under. */
export function categoryAndBelow(categories: readonly Category[], id: number): Set<number> {
  const found = new Set([id]);
  // Each pass adds the children of what was found; it ends when one adds nothing.
  let added = true;
  while (added) {
    added = false;
    for (const category of categories) {
      if (category.parent_id !== null && found.has(category.parent_id) && !found.has(category.id)) {
        found.add(category.id);
        added = true;
      }
    }
  }
  return found;
}
