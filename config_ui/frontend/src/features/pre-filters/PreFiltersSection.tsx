import { useMemo } from "react";

import { FilterBuilder } from "@/components/filters/FilterBuilder";
import { useWorkspace } from "@/context/WorkspaceContext";
import { qualifiedColumnOptions } from "@/lib/filters/options";
import { joinIndexById, resolveSourceFile } from "@/lib/joins/scope";

export function PreFiltersSection() {
  const {
    activeBlueprint,
    sourceFiles,
    updateRootPreFilters,
    updateJoinPreFilters,
  } = useWorkspace();

  const rootSourceFile = useMemo(
    () =>
      sourceFiles.find(
        (file) => file.id === activeBlueprint.sources.rootSourceFileId,
      ) ?? null,
    [activeBlueprint.sources.rootSourceFileId, sourceFiles],
  );

  const rootAlias = activeBlueprint.sources.rootAlias.trim();
  const rootColumnOptions = useMemo(() => {
    if (!rootSourceFile || !rootAlias) {
      return [];
    }
    return qualifiedColumnOptions(rootAlias, rootSourceFile.columns);
  }, [rootAlias, rootSourceFile]);

  const hasRootSource = Boolean(rootSourceFile && rootAlias);

  return (
    <div className="space-y-5">
      <p className="text-xs text-[var(--color-text-muted)]">
        Pre-filters run before joins merge. Configure root-table rules here;
        join-file rules use each join&apos;s alias only.
      </p>

      <section className="space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-[var(--color-text)]">
            Root table
          </h4>
          <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
            {hasRootSource
              ? `Alias ${rootAlias} · maps to blueprint.pre_filters`
              : "Select a root source in the Sources section first."}
          </p>
        </div>

        {hasRootSource ? (
          <FilterBuilder
            filters={activeBlueprint.rootPreFilters}
            columnOptions={rootColumnOptions}
            onChange={(filters) => updateRootPreFilters(() => filters)}
            emptyMessage="No root pre-filters yet. Add a predicate, group, or expression."
          />
        ) : (
          <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
            Configure the root source and alias before adding pre-filters.
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-[var(--color-text)]">
            Join tables
          </h4>
          <p className="text-xs text-[var(--color-text-muted)]">
            Join pre-filters use each join file&apos;s alias only (e.g.{" "}
            <code className="font-mono">dept.status</code>).
          </p>
        </div>

        {activeBlueprint.joins.length === 0 ? (
          <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-4 text-xs text-[var(--color-text-subtle)]">
            No joins configured for this blueprint yet.
          </div>
        ) : (
          <div className="space-y-4">
            {activeBlueprint.joins.map((join) => {
              const joinFile = resolveSourceFile(sourceFiles, join.sourceFileId);
              const joinAlias = join.alias.trim();
              const joinColumnOptions =
                joinFile && joinAlias
                  ? qualifiedColumnOptions(joinAlias, joinFile.columns)
                  : [];
              const joinIndex = joinIndexById(activeBlueprint, join.id);

              return (
                <div
                  key={join.id}
                  className="space-y-2 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3"
                >
                  <p className="text-xs font-medium text-[var(--color-text)]">
                    Join {joinIndex + 1}: {joinFile?.fileName ?? "Unknown"} ·
                    alias {joinAlias || "—"}
                  </p>
                  <FilterBuilder
                    filters={join.preFilters}
                    columnOptions={joinColumnOptions}
                    onChange={(filters) =>
                      updateJoinPreFilters(join.id, () => filters)
                    }
                    emptyMessage={`No pre-filters for ${joinAlias || "join"}.`}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
