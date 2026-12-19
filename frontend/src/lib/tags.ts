import type { QueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { createTag } from '@/api/sdk.gen';
import { invalidate, TAG_QUERIES } from '@/lib/queries';

/** The tags chosen in a form for an income, expense or transfer. */
export interface TagValues {
  /** The ids of the user's tags chosen, as strings, as form fields hold them. */
  tags: string[];
  /** Tags to create, by name. */
  newTags: string[];
}

/**
 * The tag fields in a form's schema, so that they are among the values it submits. They need no
 * other check: `TagsField` (`@/components/tags`) adds only names a tag can have.
 */
export const zTagFields = { tags: z.array(z.string()), newTags: z.array(z.string()) };

/** The tag fields of a form for `tagIds`, the tags of an income, expense or transfer. */
export function tagValues(tagIds: readonly number[] = []): TagValues {
  return { tags: tagIds.map(String), newTags: [] };
}

/**
 * The ids of the tags chosen, once the new ones are created. Each tag created stays even if what it
 * is for then cannot be saved: `onCreated` is told the form's tags after each one, so that it is
 * chosen in the form, and trying again does not create it twice.
 */
export async function saveTags(
  queryClient: QueryClient,
  { tags, newTags }: TagValues,
  onCreated: (values: TagValues) => void,
): Promise<number[]> {
  const tagIds = tags.map(Number);
  const left = [...newTags];
  for (const name of newTags) {
    const { data: tag } = await createTag({ body: { name }, throwOnError: true });
    await invalidate(queryClient, TAG_QUERIES);
    tagIds.push(tag.id);
    left.shift();
    onCreated({ tags: tagIds.map(String), newTags: [...left] });
  }
  return tagIds;
}
