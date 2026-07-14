import { ChevronDown } from "lucide-react";

import { useSearchableCombobox } from "@/hooks/useSearchableCombobox";
import { cn } from "@/lib/utils";
import type { ComboboxOption } from "@/lib/combobox";

export type SearchableComboboxProps = {
  options: ComboboxOption[];
  value: string | null;
  onValueChange: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  className?: string;
};

export function SearchableCombobox({
  options,
  value,
  onValueChange,
  placeholder = "Search…",
  emptyMessage = "No matches",
  disabled = false,
  id,
  "aria-label": ariaLabel,
  className,
}: SearchableComboboxProps) {
  const {
    containerRef,
    listboxId,
    inputId,
    open,
    openList,
    inputValue,
    onInputChange,
    onInputKeyDown,
    filteredOptions,
    highlightedIndex,
    selectOption,
    selectedOption,
    setHighlightedIndex,
  } = useSearchableCombobox({ options, value, onValueChange, disabled });

  const resolvedInputId = id ?? inputId;

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <div className="relative">
        <input
          id={resolvedInputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && filteredOptions[highlightedIndex]
              ? `${listboxId}-option-${filteredOptions[highlightedIndex].value}`
              : undefined
          }
          aria-label={ariaLabel}
          disabled={disabled}
          value={inputValue}
          placeholder={selectedOption ? undefined : placeholder}
          onChange={(event) => onInputChange(event.target.value)}
          onFocus={openList}
          onKeyDown={onInputKeyDown}
          className={cn(
            "flex h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] py-2 pl-3 pr-9 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] disabled:cursor-not-allowed disabled:opacity-60",
          )}
        />
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-text-subtle)]"
          aria-hidden
        />
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={resolvedInputId}
          className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] py-1 shadow-[var(--shadow-card)]"
        >
          {filteredOptions.length === 0 ? (
            <li
              role="option"
              aria-disabled
              className="px-3 py-2 text-sm text-[var(--color-text-subtle)]"
            >
              {emptyMessage}
            </li>
          ) : (
            filteredOptions.map((option, index) => {
              const isHighlighted = index === highlightedIndex;
              const isSelected = option.value === value;

              return (
                <li
                  key={option.value}
                  id={`${listboxId}-option-${option.value}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled || undefined}
                  onMouseEnter={() => {
                    if (!option.disabled) {
                      setHighlightedIndex(index);
                    }
                  }}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectOption(option)}
                  className={cn(
                    "cursor-pointer px-3 py-2 text-sm",
                    option.disabled &&
                      "cursor-not-allowed opacity-50",
                    isHighlighted &&
                      "bg-[var(--color-accent-subtle)] text-[var(--color-accent)]",
                    isSelected && !isHighlighted && "font-medium",
                    !isHighlighted &&
                      !option.disabled &&
                      "text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]",
                  )}
                >
                  {option.label}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
