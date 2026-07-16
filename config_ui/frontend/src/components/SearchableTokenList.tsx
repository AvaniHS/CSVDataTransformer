import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { filterComboboxOptions, type ComboboxOption } from "@/lib/combobox";
import { cn } from "@/lib/utils";

export type SearchableTokenListProps = {
  tokens: ComboboxOption[];
  title: string;
  description?: string;
  /** When the scoped pool has no tokens at all. */
  emptyMessage?: string;
  /** When the search query matches nothing. */
  noMatchesMessage?: string;
  searchPlaceholder?: string;
  /** Accessible name for the filter input (defaults from title). */
  searchAriaLabel?: string;
  /** When set, each token is a button that inserts on click. */
  onInsert?: (tokenValue: string) => void;
  className?: string;
  listClassName?: string;
};

/**
 * Filter-as-you-type token panel for Advanced expression sidebars
 * (derivations, pre-join keys) and section token pools.
 */
export function SearchableTokenList({
  tokens,
  title,
  description,
  emptyMessage = "No tokens in scope yet.",
  noMatchesMessage = "No matching tokens.",
  searchPlaceholder = "Filter tokens…",
  searchAriaLabel,
  onInsert,
  className,
  listClassName,
}: SearchableTokenListProps) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const listId = useId();
  const filterLabel = searchAriaLabel ?? `Filter ${title}`;

  const filtered = filterComboboxOptions(tokens, query);
  const showSearch = tokens.length > 0;

  return (
    <aside
      className={cn(
        "rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3",
        className,
      )}
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
        {title}
      </h3>
      {description ? (
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          {description}
        </p>
      ) : null}

      {showSearch ? (
        <label className="mt-3 grid gap-1 text-xs" htmlFor={searchId}>
          <span className="sr-only">{filterLabel}</span>
          <Input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            aria-controls={listId}
            aria-label={filterLabel}
            className="h-8 bg-[var(--color-surface)] text-xs"
            autoComplete="off"
          />
        </label>
      ) : null}

      {tokens.length === 0 ? (
        <p className="mt-3 text-xs text-[var(--color-text-muted)]">
          {emptyMessage}
        </p>
      ) : filtered.length === 0 ? (
        <p className="mt-3 text-xs text-[var(--color-text-muted)]">
          {noMatchesMessage}
        </p>
      ) : (
        <ul
          id={listId}
          className={cn(
            "mt-3 max-h-64 space-y-1 overflow-y-auto font-mono text-xs text-[var(--color-text-muted)]",
            listClassName,
          )}
        >
          {filtered.map((token) => (
            <li key={token.value} className="truncate">
              {onInsert ? (
                <button
                  type="button"
                  className="w-full truncate rounded px-1 py-0.5 text-left hover:bg-[var(--color-surface)] hover:text-[var(--color-accent)]"
                  onClick={() => onInsert(token.value)}
                  title={`Insert ${token.label}`}
                >
                  {token.label}
                </button>
              ) : (
                token.label
              )}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
