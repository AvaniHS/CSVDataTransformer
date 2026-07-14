import { useCallback, useState } from "react";

import { ValidationBanner } from "@/components/ValidationBanner";
import { useWorkspace } from "@/context/WorkspaceContext";
import { DerivationsSection } from "@/features/derivations/DerivationsSection";
import { JoinsSection } from "@/features/joins/JoinsSection";
import { MappingGridSection } from "@/features/mappings/MappingGridSection";
import { PostFiltersSection } from "@/features/post-filters/PostFiltersSection";
import { PreFiltersSection } from "@/features/pre-filters/PreFiltersSection";
import { SourcesConfigurationSection } from "@/features/sources/SourcesConfigurationSection";
import { TargetConfigurationSection } from "@/features/target/TargetConfigurationSection";
import type { Blueprint } from "@/lib/blueprints";
import { ViewportSection } from "@/layouts/ViewportSection";
import {
  VIEWPORT_SECTIONS,
  type ViewportSectionId,
} from "@/types/workspace";

type BlueprintViewportProps = {
  activeBlueprint: Blueprint;
};

type ExpandedMap = Partial<Record<ViewportSectionId, boolean>>;

function sectionChildren(sectionId: string) {
  if (sectionId === "target") {
    return <TargetConfigurationSection />;
  }
  if (sectionId === "sources") {
    return <SourcesConfigurationSection />;
  }
  if (sectionId === "pre-filters") {
    return <PreFiltersSection />;
  }
  if (sectionId === "joins") {
    return <JoinsSection />;
  }
  if (sectionId === "derivations") {
    return <DerivationsSection />;
  }
  if (sectionId === "post-filters") {
    return <PostFiltersSection />;
  }
  if (sectionId === "mapping") {
    return <MappingGridSection />;
  }
  return undefined;
}

function collapsedSummaryFor(
  sectionId: ViewportSectionId,
  blueprint: Blueprint,
): string | undefined {
  if (sectionId === "target") {
    const cols = blueprint.target.columns.length;
    const name = blueprint.target.fileName.trim();
    if (!name && cols === 0) {
      return "Not configured";
    }
    return [name || "unnamed output", `${cols} column${cols === 1 ? "" : "s"}`]
      .filter(Boolean)
      .join(" · ");
  }
  if (sectionId === "sources") {
    const root = blueprint.sources.rootAlias.trim();
    const included = blueprint.sources.includedSourceFileIds.length;
    if (!blueprint.sources.rootSourceFileId) {
      return "No root source";
    }
    return `${root || "root"} · ${included} file${included === 1 ? "" : "s"}`;
  }
  if (sectionId === "pre-filters") {
    return `${blueprint.rootPreFilters.length} rule${blueprint.rootPreFilters.length === 1 ? "" : "s"}`;
  }
  if (sectionId === "joins") {
    return `${blueprint.joins.length} join${blueprint.joins.length === 1 ? "" : "s"}`;
  }
  if (sectionId === "derivations") {
    return `${blueprint.derivations.length} derivation${blueprint.derivations.length === 1 ? "" : "s"}`;
  }
  if (sectionId === "post-filters") {
    return `${blueprint.postFilters.length} rule${blueprint.postFilters.length === 1 ? "" : "s"}`;
  }
  if (sectionId === "mapping") {
    return `${blueprint.mappings.length} mapping${blueprint.mappings.length === 1 ? "" : "s"}`;
  }
  return undefined;
}

export function BlueprintViewport({ activeBlueprint }: BlueprintViewportProps) {
  const { metadata, activeBlueprintIssues } = useWorkspace();
  /** Per-blueprint section expand state; missing entry defaults to expanded. */
  const [expandedByBlueprint, setExpandedByBlueprint] = useState<
    Record<string, ExpandedMap>
  >({});

  const isSectionExpanded = useCallback(
    (sectionId: ViewportSectionId) => {
      const map = expandedByBlueprint[activeBlueprint.id];
      if (!map || map[sectionId] === undefined) {
        return true;
      }
      return map[sectionId] === true;
    },
    [activeBlueprint.id, expandedByBlueprint],
  );

  const setSectionExpanded = useCallback(
    (sectionId: ViewportSectionId, expanded: boolean) => {
      setExpandedByBlueprint((current) => ({
        ...current,
        [activeBlueprint.id]: {
          ...current[activeBlueprint.id],
          [sectionId]: expanded,
        },
      }));
    },
    [activeBlueprint.id],
  );

  function expandAll() {
    const next: ExpandedMap = {};
    for (const section of VIEWPORT_SECTIONS) {
      next[section.id] = true;
    }
    setExpandedByBlueprint((current) => ({
      ...current,
      [activeBlueprint.id]: next,
    }));
  }

  function collapseAll() {
    const next: ExpandedMap = {};
    for (const section of VIEWPORT_SECTIONS) {
      next[section.id] = false;
    }
    setExpandedByBlueprint((current) => ({
      ...current,
      [activeBlueprint.id]: next,
    }));
  }

  return (
    <main
      className="min-w-0 flex-1 overflow-y-auto bg-[var(--color-bg)]"
      aria-label="Blueprint configuration"
    >
      <div className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-5 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--color-text)]">
              {activeBlueprint.label}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              sequence_order {activeBlueprint.sequenceOrder} — configure
              sections below
            </p>
            <p className="mt-1 font-mono text-xs text-[var(--color-text-subtle)]">
              {metadata.migrationId} · {metadata.clientId} · v{metadata.version}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              className="text-xs text-[var(--color-accent)] hover:underline"
              onClick={expandAll}
            >
              Expand all
            </button>
            <button
              type="button"
              className="text-xs text-[var(--color-accent)] hover:underline"
              onClick={collapseAll}
            >
              Collapse all
            </button>
          </div>
        </div>
        {activeBlueprintIssues.length > 0 ? (
          <div className="mt-3">
            <ValidationBanner issues={activeBlueprintIssues} />
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-[var(--section-gap)] p-4 lg:p-5">
        {VIEWPORT_SECTIONS.map((section) => (
          <ViewportSection
            key={section.id}
            section={section}
            expanded={isSectionExpanded(section.id)}
            onExpandedChange={(expanded) =>
              setSectionExpanded(section.id, expanded)
            }
            collapsedSummary={collapsedSummaryFor(section.id, activeBlueprint)}
          >
            {sectionChildren(section.id)}
          </ViewportSection>
        ))}
      </div>
    </main>
  );
}
