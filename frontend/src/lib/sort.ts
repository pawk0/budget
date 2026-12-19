/** Compares things by name in the user's language, for `toSorted`. */
export function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name);
}
