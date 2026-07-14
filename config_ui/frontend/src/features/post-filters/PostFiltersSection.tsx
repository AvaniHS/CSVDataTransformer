import { useMemo } from "react";

import { FilterBuilder } from "@/components/filters/FilterBuilder";
import { useWorkspace } from "@/context/WorkspaceContext";
import { targetColumnOptions } from "@/lib/filters/options";

export function PostFiltersSection() {
  const { activeBlueprint, updatePostFilters } = useWorkspace();

  const columnOptions = useMemo(
    () =>
      targetColumnOptions(
        activeBlueprint.target.columns.map((column) => column.name),
      ),
    [activeBlueprint.target.columns],
  );

  const hasTargetColumns = columnOptions.length > 0;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">
        Post-filters run after mappings on the target DataFrame. Use unqualified
        target column names from the Target section (e.g.{" "}
        <code className="font-mono">employee_id</code>).
      </p>

      {!hasTargetColumns ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Define target columns in the Target section before adding post-filters.
        </div>
      ) : (
        <FilterBuilder
          filters={activeBlueprint.postFilters}
          columnOptions={columnOptions}
          onChange={(filters) => updatePostFilters(() => filters)}
          emptyMessage="No post-filters yet. Add a predicate, group, or expression."
          leftLabel="Target column"
          rightLabel="Value"
        />
      )}
    </div>
  );
}
