import { Trash2 } from "lucide-react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FILTER_OPERATOR_OPTIONS,
  RIGHT_TYPE_OPTIONS,
} from "@/lib/filters/options";
import type { ComboboxOption } from "@/lib/combobox";
import { NULL_FILTER_OPERATORS, type FilterPredicate } from "@/types/filters";

function isNullOperator(operator: string): boolean {
  return (NULL_FILTER_OPERATORS as ReadonlySet<string>).has(operator);
}

type PredicateRowProps = {
  predicate: FilterPredicate;
  leftColumnOptions: ComboboxOption[];
  rightColumnOptions: ComboboxOption[];
  onChange: (predicate: FilterPredicate) => void;
  onRemove: () => void;
  leftLabel?: string;
  rightLabel?: string;
  leftPlaceholder?: string;
};

export function PredicateRow({
  predicate,
  leftColumnOptions,
  rightColumnOptions,
  onChange,
  onRemove,
  leftLabel = "Column",
  rightLabel = "Value",
  leftPlaceholder = "alias.column",
}: PredicateRowProps) {
  const hideRight = isNullOperator(predicate.operator);

  return (
    <div className="flex flex-col gap-2 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 lg:flex-row lg:items-end">
      <label className="grid min-w-0 flex-1 gap-1 text-xs">
        <span className="font-medium text-[var(--color-text-muted)]">
          {leftLabel}
        </span>
        <SearchableCombobox
          options={leftColumnOptions}
          value={predicate.left || null}
          onValueChange={(value) => onChange({ ...predicate, left: value })}
          placeholder={leftPlaceholder}
          emptyMessage="No columns"
          aria-label="Left operand"
        />
      </label>

      <label className="grid w-full gap-1 text-xs lg:w-40">
        <span className="font-medium text-[var(--color-text-muted)]">
          Operator
        </span>
        <SearchableCombobox
          options={FILTER_OPERATOR_OPTIONS}
          value={predicate.operator}
          onValueChange={(value) =>
            onChange({
              ...predicate,
              operator: value,
              right: isNullOperator(value) ? "" : predicate.right,
            })
          }
          placeholder="Operator"
          emptyMessage="No operators"
          aria-label="Filter operator"
        />
      </label>

      {!hideRight ? (
        <>
          <label className="grid w-full gap-1 text-xs lg:w-36">
            <span className="font-medium text-[var(--color-text-muted)]">
              Right type
            </span>
            <SearchableCombobox
              options={RIGHT_TYPE_OPTIONS}
              value={predicate.rightType}
              onValueChange={(value) =>
                onChange({
                  ...predicate,
                  rightType: value as FilterPredicate["rightType"],
                  right: "",
                })
              }
              placeholder="Type"
              emptyMessage="No types"
              aria-label="Right operand type"
            />
          </label>

          <label className="grid min-w-0 flex-1 gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              {rightLabel}
            </span>
            {predicate.rightType === "column" ? (
              <SearchableCombobox
                options={rightColumnOptions}
                value={predicate.right || null}
                onValueChange={(value) =>
                  onChange({ ...predicate, right: value })
                }
                placeholder="alias.column"
                emptyMessage="No columns"
                aria-label="Right operand column"
              />
            ) : (
              <Input
                value={predicate.right}
                onChange={(event) =>
                  onChange({ ...predicate, right: event.target.value })
                }
                placeholder={
                  predicate.operator === "IN" || predicate.operator === "NOT_IN"
                    ? "a, b, c"
                    : "literal value"
                }
                aria-label="Right operand literal"
              />
            )}
          </label>
        </>
      ) : null}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-9 shrink-0 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
        onClick={onRemove}
        aria-label="Remove predicate"
        title="Remove predicate"
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
