import { useMemo } from "react";

import { FilterBuilder } from "@/components/filters/FilterBuilder";
import { useWorkspace } from "@/context/WorkspaceContext";
import { targetColumnOptions } from "@/lib/filters/options";

export function PostFiltersSection() {
  const { activeBlueprint, updatePostFilters } = useWorkspace();

  const columnOptions = useMemo(() => {
    const mappedNames = activeBlueprint.mappings
      .map((mapping) => mapping.targetColumn.trim())
      .filter((name) => name.length > 0);
    const names =
      mappedNames.length > 0
        ? [...new Set(mappedNames)]
        : activeBlueprint.target.columns
            .map((column) => column.name.trim())
            .filter((name) => name.length > 0);
    return targetColumnOptions(names);
  }, [activeBlueprint.mappings, activeBlueprint.target.columns]);

  const hasMappedColumns = activeBlueprint.mappings.some(
    (mapping) => mapping.targetColumn.trim().length > 0,
  );
  const hasTargetColumns = columnOptions.length > 0;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">
        Post-filters run after Mapping on the output / target columns (e.g.{" "}
        <code className="font-mono">department_name</code>), not source aliases
        like <code className="font-mono">dept.name</code>. To filter a source
        table before or with a join, use Pre-filters on that source.
      </p>

      {!hasTargetColumns ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Define target columns in Target, then map them in Mapping before
          adding post-filters.
        </div>
      ) : (
        <>
          {!hasMappedColumns ? (
            <p
              role="status"
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-2 text-xs text-[var(--color-text-muted)]"
            >
              Tip: fill Mapping rows first so post-filter pickers match exported
              target columns. Showing Target column names for now.
            </p>
          ) : null}
          <FilterBuilder
            filters={activeBlueprint.postFilters}
            columnOptions={columnOptions}
            onChange={(filters) => updatePostFilters(() => filters)}
            emptyMessage="No post-filters yet. Add a predicate, group, or expression."
            leftLabel="Target column"
            rightLabel="Value"
            leftPlaceholder="target_column"
            expressionPlaceholder="target_column > 0"
            expressionTokensEmptyMessage="Map target columns in Mapping first."
          />
        </>
      )}
    </div>
  );
}
