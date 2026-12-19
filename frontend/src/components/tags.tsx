import { useSuspenseQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { getTagsOptions } from '@/api/@tanstack/react-query.gen';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sameName } from '@/lib/products';
import type { TagValues } from '@/lib/tags';

interface TagsFieldProps {
  /** The tags chosen. */
  value: TagValues;
  onChange: (value: TagValues) => void;
}

/** The tags of an income, expense or transfer: any of the user's, and new ones named here. */
export function TagsField({ value: { tags: chosen, newTags }, onChange }: TagsFieldProps) {
  const { data: tags } = useSuspenseQuery(getTagsOptions());
  const id = useId();
  const [name, setName] = useState('');

  /** Chooses the tag of the name typed: one of the user's if they have it, else a new one. */
  const add = () => {
    const typed = name.trim();
    if (typed === '') {
      return;
    }
    const existing = tags.find((tag) => sameName(tag.name, typed));
    if (existing) {
      if (!chosen.includes(String(existing.id))) {
        onChange({ tags: [...chosen, String(existing.id)], newTags: [...newTags] });
      }
    } else if (!newTags.some((each) => sameName(each, typed))) {
      onChange({ tags: [...chosen], newTags: [...newTags, typed] });
    }
    setName('');
  };

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-3 text-sm font-semibold">Tags</legend>
      {tags.length + newTags.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {tags.map((tag) => (
            <TagCheckbox
              key={tag.id}
              label={tag.name}
              checked={chosen.includes(String(tag.id))}
              onCheckedChange={(checked) => {
                onChange({
                  tags: checked
                    ? [...chosen, String(tag.id)]
                    : chosen.filter((each) => each !== String(tag.id)),
                  newTags: [...newTags],
                });
              }}
            />
          ))}
          {newTags.map((tagName) => (
            <TagCheckbox
              key={`new-${tagName}`}
              label={`${tagName} (new)`}
              checked
              onCheckedChange={() => {
                onChange({
                  tags: [...chosen],
                  newTags: newTags.filter((each) => each !== tagName),
                });
              }}
            />
          ))}
        </ul>
      )}
      <div className="grid gap-2">
        <Label htmlFor={id}>New tag</Label>
        <div className="flex gap-2">
          <Input
            id={id}
            className="max-w-60"
            maxLength={30}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            onKeyDown={(event) => {
              // Adds the tag rather than submitting the form.
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={add}>
            Add tag
          </Button>
        </div>
      </div>
    </fieldset>
  );
}

interface TagCheckboxProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

function TagCheckbox({ label, checked, onCheckedChange }: TagCheckboxProps) {
  const id = useId();
  return (
    <li className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(state) => {
          onCheckedChange(state === true);
        }}
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </li>
  );
}

/** The tags of an income, expense or transfer in a list, by name. */
export function TagBadges({ tagIds }: { tagIds: readonly number[] }) {
  const { data: tagNames } = useSuspenseQuery({
    ...getTagsOptions(),
    select: (tags) => new Map(tags.map(({ id, name }) => [id, name])),
  });

  if (tagIds.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Tags" className="mt-1 flex flex-wrap gap-1">
      {tagIds.map((id) => (
        <li key={id}>
          <Badge variant="secondary">{tagNames.get(id) ?? 'Unknown tag'}</Badge>
        </li>
      ))}
    </ul>
  );
}
