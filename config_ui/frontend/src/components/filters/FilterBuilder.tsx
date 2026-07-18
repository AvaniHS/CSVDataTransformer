import { Plus, Trash2 } from "lucide-react";
import { useRef } from "react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PredicateRow } from "@/components/filters/PredicateRow";
import { insertTokenAtCaret } from "@/lib/filters/insertToken";
import { LOGIC_OPTIONS } from "@/lib/filters/options";
import {
  appendFilterNode,
  removeFilterNode,
  updateFilterNode,
} from "@/lib/filters/tree";
import type { ComboboxOption } from "@/lib/combobox";
import {
  createFilterExpression,
  createFilterGroup,
  createFilterPredicate,
  type FilterExpression,
  type FilterGroup,
  type FilterNode,
} from "@/types/filters";

type FilterBuilderProps = {
  filters: FilterNode[];
  onChange: (filters: FilterNode[]) => void;
  emptyMessage?: string;
  allowExpressions?: boolean;
  /** Used for both sides when scoped options are omitted. */
  columnOptions?: ComboboxOption[];
  leftColumnOptions?: ComboboxOption[];
  rightColumnOptions?: ComboboxOption[];
  leftLabel?: string;
  rightLabel?: string;
  leftPlaceholder?: string;
  expressionPlaceholder?: string;
  /** Shown under expression rows when the scoped token list is empty. */
  expressionTokensEmptyMessage?: string;
};

function resolveColumnOptions({
  columnOptions,
  leftColumnOptions,
  rightColumnOptions,
}: Pick<
  FilterBuilderProps,
  "columnOptions" | "leftColumnOptions" | "rightColumnOptions"
>) {
  const left = leftColumnOptions ?? columnOptions ?? [];
  const right = rightColumnOptions ?? columnOptions ?? left;
  return { left, right };
}

function ExpressionRow({
  expression,
  onChange,
  onRemove,
  placeholder,
  tokens,
  tokensEmptyMessage,
}: {
  expression: FilterExpression;
  onChange: (expression: FilterExpression) => void;
  onRemove: () => void;
  placeholder: string;
  tokens: ComboboxOption[];
  tokensEmptyMessage: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const insertToken = (token: string) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? expression.value.length;
    const end = input?.selectionEnd ?? start;
    const next = insertTokenAtCaret(expression.value, token, start, end);
    onChange({ ...expression, value: next.value });
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(next.caret, next.caret);
    });
  };

  return (
    <div className="space-y-2 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="grid min-w-0 flex-1 gap-1 text-xs">
          <span className="font-medium text-[var(--color-text-muted)]">
            Expression
          </span>
          <Input
            ref={inputRef}
            value={expression.value}
            onChange={(event) =>
              onChange({ ...expression, value: event.target.value })
            }
            placeholder={placeholder}
            className="font-mono"
            aria-label="Filter expression"
          />
        </label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 w-9 shrink-0 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
          onClick={onRemove}
          aria-label="Remove expression"
          title="Remove expression"
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>

      <div>
        <p className="text-xs font-medium text-[var(--color-text-muted)]">
          Available tokens
        </p>
        <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
          Click a token to insert it at the caret.
        </p>
        {tokens.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--color-text-muted)]">
            {tokensEmptyMessage}
          </p>
        ) : (
          <ul className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
            {tokens.map((token) => (
              <li key={token.value}>
                <button
                  type="button"
                  className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-2 py-1 font-mono text-xs text-[var(--color-text)] hover:border-[var(--color-border)] hover:bg-[var(--color-surface)]"
                  onClick={() => insertToken(token.value)}
                  title={`Insert ${token.label}`}
                >
                  {token.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function FilterGroupEditor({
  group,
  onChange,
  onRemove,
  builderProps,
}: {
  group: FilterGroup;
  onChange: (group: FilterGroup) => void;
  onRemove: () => void;
  builderProps: Omit<FilterBuilderProps, "filters" | "onChange">;
}) {
  const updateConditions = (conditions: FilterNode[]) => {
    onChange({ ...group, conditions });
  };

  return (
    <div className="rounded-md border border-[var(--color-accent-subtle)] bg-[var(--color-accent-subtle)]/20 p-3">
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-[var(--color-text-muted)]">Logic</span>
          <SearchableCombobox
            options={LOGIC_OPTIONS}
            value={group.logic}
            onValueChange={(value) =>
              onChange({ ...group, logic: value as FilterGroup["logic"] })
            }
            placeholder="AND / OR"
            emptyMessage="No logic"
            aria-label="Group logic"
            className="w-32"
          />
        </label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto h-9 w-9 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
          onClick={onRemove}
          aria-label="Remove group"
          title="Remove group"
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>

      <FilterNodeList
        filters={group.conditions}
        onChange={updateConditions}
        {...builderProps}
      />
    </div>
  );
}

function FilterNodeList({
  filters,
  onChange,
  allowExpressions = true,
  columnOptions,
  leftColumnOptions,
  rightColumnOptions,
  leftLabel,
  rightLabel,
  leftPlaceholder = "alias.column",
  expressionPlaceholder = "alias.column > 0",
  expressionTokensEmptyMessage = "No tokens in scope yet.",
}: FilterBuilderProps) {
  const { left, right } = resolveColumnOptions({
    columnOptions,
    leftColumnOptions,
    rightColumnOptions,
  });

  const removeNode = (nodeId: string) => {
    onChange(removeFilterNode(filters, nodeId));
  };

  const updateNode = (
    nodeId: string,
    updater: (node: FilterNode) => FilterNode,
  ) => {
    onChange(updateFilterNode(filters, nodeId, updater));
  };

  return (
    <div className="space-y-2">
      {filters.map((node) => {
        if (node.kind === "predicate") {
          return (
            <PredicateRow
              key={node.id}
              predicate={node}
              leftColumnOptions={left}
              rightColumnOptions={right}
              leftLabel={leftLabel}
              rightLabel={rightLabel}
              leftPlaceholder={leftPlaceholder}
              onChange={(predicate) => updateNode(node.id, () => predicate)}
              onRemove={() => removeNode(node.id)}
            />
          );
        }

        if (node.kind === "expression") {
          return (
            <ExpressionRow
              key={node.id}
              expression={node}
              placeholder={expressionPlaceholder}
              tokens={left}
              tokensEmptyMessage={expressionTokensEmptyMessage}
              onChange={(expression) => updateNode(node.id, () => expression)}
              onRemove={() => removeNode(node.id)}
            />
          );
        }

        return (
          <FilterGroupEditor
            key={node.id}
            group={node}
            onChange={(group) => updateNode(node.id, () => group)}
            onRemove={() => removeNode(node.id)}
            builderProps={{
              allowExpressions,
              columnOptions,
              leftColumnOptions,
              rightColumnOptions,
              leftLabel,
              rightLabel,
              leftPlaceholder,
              expressionPlaceholder,
              expressionTokensEmptyMessage,
            }}
          />
        );
      })}

      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            onChange(appendFilterNode(filters, createFilterPredicate()))
          }
        >
          <Plus className="size-4" aria-hidden />
          Add predicate
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            onChange(appendFilterNode(filters, createFilterGroup()))
          }
        >
          <Plus className="size-4" aria-hidden />
          Add group
        </Button>
        {allowExpressions ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              onChange(appendFilterNode(filters, createFilterExpression()))
            }
          >
            <Plus className="size-4" aria-hidden />
            Add expression
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function FilterBuilder({
  filters,
  onChange,
  emptyMessage = "No filters defined.",
  allowExpressions = true,
  columnOptions,
  leftColumnOptions,
  rightColumnOptions,
  leftLabel,
  rightLabel,
  leftPlaceholder,
  expressionPlaceholder,
  expressionTokensEmptyMessage,
}: FilterBuilderProps) {
  const { left } = resolveColumnOptions({
    columnOptions,
    leftColumnOptions,
    rightColumnOptions,
  });

  if (left.length === 0) {
    return (
      <p className="text-xs text-[var(--color-text-muted)]">{emptyMessage}</p>
    );
  }

  if (filters.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-[var(--color-text-muted)]">{emptyMessage}</p>
        <FilterNodeList
          filters={filters}
          onChange={onChange}
          allowExpressions={allowExpressions}
          columnOptions={columnOptions}
          leftColumnOptions={leftColumnOptions}
          rightColumnOptions={rightColumnOptions}
          leftLabel={leftLabel}
          rightLabel={rightLabel}
          leftPlaceholder={leftPlaceholder}
          expressionPlaceholder={expressionPlaceholder}
          expressionTokensEmptyMessage={expressionTokensEmptyMessage}
        />
      </div>
    );
  }

  return (
    <FilterNodeList
      filters={filters}
      onChange={onChange}
      allowExpressions={allowExpressions}
      columnOptions={columnOptions}
      leftColumnOptions={leftColumnOptions}
      rightColumnOptions={rightColumnOptions}
      leftLabel={leftLabel}
      rightLabel={rightLabel}
      leftPlaceholder={leftPlaceholder}
      expressionPlaceholder={expressionPlaceholder}
      expressionTokensEmptyMessage={expressionTokensEmptyMessage}
    />
  );
}
