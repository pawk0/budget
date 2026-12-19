import { type Ref, useId, useRef, useState } from 'react';

import type { ControlProps } from '@/components/form-field';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { sameName } from '@/lib/products';
import { cn } from '@/lib/utils';

export interface ComboboxOption {
  id: number;
  label: string;
}

interface ComboboxProps {
  control: ControlProps;
  /** The text in the input: the chosen option's label, or what the user typed. */
  value: string;
  /** Options that match the text, as the API found them. */
  options: readonly ComboboxOption[];
  /** The user typed: whatever was chosen is no longer. */
  onType: (text: string) => void;
  onChoose: (option: ComboboxOption) => void;
  onBlur: () => void;
  /**
   * The last option, which keeps the typed text as the name of something new (`New shop "Lidl"`);
   * offered unless an option has that name already. Without it, only the options are offered.
   */
  newLabel?: (text: string) => string;
  ref?: Ref<HTMLInputElement>;
}

type Entry = { kind: 'option'; option: ComboboxOption } | { kind: 'new' };

/**
 * A text input that suggests the options matching what is typed, below it, to choose with the
 * mouse or the arrow keys and Enter (the WAI-ARIA combobox pattern, with a list of suggestions). Text
 * that matches no option can be kept, for the form to create what it names.
 */
export function Combobox({
  control,
  value,
  options,
  onType,
  onChoose,
  onBlur,
  newLabel,
  ref,
}: ComboboxProps) {
  const listId = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  // The list shows only while the input has the focus.
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);

  const typed = value.trim();
  const entries: Entry[] = [
    ...options.map((option): Entry => ({ kind: 'option', option })),
    ...(newLabel && typed !== '' && !options.some(({ label }) => sameName(label, typed))
      ? [{ kind: 'new' } as const]
      : []),
  ];
  const expanded = open && focused && entries.length > 0;
  const activeIndex = Math.min(active, entries.length - 1);
  const optionId = (index: number) => `${listId}-${String(index)}`;

  function choose(entry: Entry | undefined) {
    if (entry?.kind === 'option') {
      onChoose(entry.option);
    }
    setOpen(false);
  }

  function move(by: number) {
    if (!expanded) {
      setOpen(true);
      setActive(by > 0 ? 0 : entries.length - 1);
    } else {
      setActive((activeIndex + by + entries.length) % entries.length);
    }
  }

  return (
    <Popover
      open={expanded}
      onOpenChange={(next) => {
        if (!next) {
          setOpen(false);
        }
      }}
    >
      <PopoverAnchor asChild>
        <Input
          {...control}
          ref={(element) => {
            input.current = element;
            if (typeof ref === 'function') {
              ref(element);
            } else if (ref) {
              ref.current = element;
            }
          }}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={expanded ? optionId(activeIndex) : undefined}
          value={value}
          onChange={(event) => {
            onType(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onClick={() => {
            setOpen((was) => !was);
          }}
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
            setOpen(false);
            onBlur();
          }}
          onKeyDown={(event) => {
            switch (event.key) {
              case 'ArrowDown':
              case 'ArrowUp':
                event.preventDefault();
                move(event.key === 'ArrowDown' ? 1 : -1);
                break;
              case 'Enter':
                // Chooses the option rather than submitting the form.
                if (expanded) {
                  event.preventDefault();
                  choose(entries[activeIndex]);
                }
                break;
            }
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        // Without the popover's animations, which would keep a list on screen, fading out, while the
        // next one opens: lists come and go as fast as the user moves between fields.
        className="w-(--radix-popover-trigger-width) min-w-56 p-1 data-[state=closed]:animate-none! data-[state=open]:animate-none!"
        // The focus stays in the input, where the user types.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
        onInteractOutside={(event) => {
          // A click in the input opens or closes the list itself.
          if (event.target === input.current) {
            event.preventDefault();
          }
        }}
      >
        <ul role="listbox" id={listId} aria-label="Suggestions" className="grid gap-0.5">
          {entries.map((entry, index) => (
            <li
              key={entry.kind === 'option' ? entry.option.id : 'new'}
              id={optionId(index)}
              role="option"
              aria-selected={index === activeIndex}
              className={cn(
                'cursor-default rounded-sm px-2 py-1.5 text-sm',
                index === activeIndex && 'bg-accent text-accent-foreground',
                entry.kind === 'new' && 'text-muted-foreground',
              )}
              // Keeps the focus in the input, which would otherwise close the list before the click.
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onMouseMove={() => {
                setActive(index);
              }}
              onClick={() => {
                choose(entry);
              }}
            >
              {entry.kind === 'option' ? entry.option.label : newLabel?.(typed)}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
