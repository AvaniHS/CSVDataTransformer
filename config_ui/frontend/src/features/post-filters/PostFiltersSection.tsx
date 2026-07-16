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
        : activeBlueprint.target.columns.map((column) => column.name);
    return targetColumnOptions(names);
  }, [activeBlueprint.mappings, activeBlueprint.target.columns]);

  const hasTargetColumns = columnOptions.length > 0;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">
        Post-filters run after mappings on the target DataFrame. Use unqualified
        target column names from Mapping (e.g.{" "}
        <code className="font-mono">employee_id</code>), not{" "}
        <code className="font-mono">alias.column</code>.
      </p>

      {!hasTargetColumns ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Define target columns and mappings before adding post-filters.
        </div>
      ) : (
        <FilterBuilder
          filters={activeBlueprint.postFilters}
          columnOptions={columnOptions}
          onChange={(filters) => updatePostFilters(() => filters)}
          emptyMessage="No post-filters yet. Add a predicate, group, or expression."
          leftLabel="Target column"
          rightLabel="Value"
          leftPlaceholder="target_column"
          expressionPlaceholder="target_column > 0"
        />
      )}
    </div>
  );
}
