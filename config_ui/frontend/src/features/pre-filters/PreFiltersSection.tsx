import { useMemo } from "react";

import { FilterBuilder } from "@/components/filters/FilterBuilder";
import { useWorkspace } from "@/context/WorkspaceContext";
import { qualifiedColumnOptions } from "@/lib/filters/options";
import { listPreFilterSourcePanels } from "@/lib/preFilters/panels";
import { resolveSourceFile } from "@/lib/joins/scope";

export function PreFiltersSection() {
  const {
    activeBlueprint,
    sourceFiles,
    updateRootPreFilters,
    updateJoinPreFilters,
    updatePendingSourcePreFilters,
  } = useWorkspace();

  const panels = useMemo(
    () => listPreFilterSourcePanels(activeBlueprint, sourceFiles),
    [activeBlueprint, sourceFiles],
  );

  const hasAnySource = panels.length > 0;

  return (
    <div className="space-y-5">
      <p className="text-xs text-[var(--color-text-muted)]">
        Pre-filters run per source before joins merge. Configure each selected
        source in order — only that source&apos;s columns and alias. Cross-table
        rules belong on the relevant source (e.g. filter{" "}
        <code className="font-mono">dept.name</code> on the departments source),
        not mixed into root.
      </p>

      {!hasAnySource ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Select a root source in the Sources section before adding pre-filters.
        </div>
      ) : (
        <div className="space-y-4">
          {panels.map((panel, index) => {
            const file = resolveSourceFile(sourceFiles, panel.sourceFileId);
            const columnOptions =
              file && panel.alias
                ? qualifiedColumnOptions(panel.alias, file.columns)
                : [];
            const ready = Boolean(file && panel.alias);

            return (
              <section
                key={panel.key}
                className="space-y-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4"
              >
                <div>
                  <h4 className="text-sm font-semibold text-[var(--color-text)]">
                    {index + 1}. {panel.fileName}
                    {panel.kind === "root" ? (
                      <span className="ml-2 text-xs font-normal text-[var(--color-text-subtle)]">
                        root
                      </span>
                    ) : null}
                  </h4>
                  <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
                    {panel.kind === "root" ? (
                      <>
                        Alias{" "}
                        <code className="font-mono">
                          {panel.alias || "—"}
                        </code>{" "}
                        · emits <code className="font-mono">pre_filters</code>
                      </>
                    ) : panel.join ? (
                      <>
                        Alias{" "}
                        <code className="font-mono">{panel.alias}</code> ·
                        emits{" "}
                        <code className="font-mono">joins[].pre_filters</code>
                      </>
                    ) : (
                      <>
                        Alias{" "}
                        <code className="font-mono">
                          {panel.alias || "—"}
                        </code>{" "}
                        (session) · create a join for this file to include these
                        rules in export
                      </>
                    )}
                  </p>
                </div>

                {!ready ? (
                  <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-4 text-xs text-[var(--color-text-muted)]">
                    {panel.kind === "root"
                      ? "Set the root alias in Sources before adding filters."
                      : "Source file is missing or has no alias yet."}
                  </div>
                ) : (
                  <FilterBuilder
                    filters={panel.filters}
                    columnOptions={columnOptions}
                    leftPlaceholder="alias.column"
                    expressionPlaceholder="alias.column > 0"
                    expressionTokensEmptyMessage={
                      panel.kind === "root"
                        ? "Select root source and alias first."
                        : "No columns for this source alias yet."
                    }
                    onChange={(filters) => {
                      if (panel.kind === "root") {
                        updateRootPreFilters(() => filters);
                        return;
                      }
                      if (panel.join) {
                        updateJoinPreFilters(panel.join.id, () => filters);
                        return;
                      }
                      updatePendingSourcePreFilters(
                        panel.sourceFileId,
                        () => filters,
                      );
                    }}
                    emptyMessage={`No pre-filters for ${panel.alias} yet. Add a predicate, group, or expression.`}
                  />
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
