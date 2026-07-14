import { DerivationsSection } from "@/features/derivations/DerivationsSection";
import { JoinsSection } from "@/features/joins/JoinsSection";
import { MappingGridSection } from "@/features/mappings/MappingGridSection";
import { PostFiltersSection } from "@/features/post-filters/PostFiltersSection";
import { PreFiltersSection } from "@/features/pre-filters/PreFiltersSection";
import { SourcesConfigurationSection } from "@/features/sources/SourcesConfigurationSection";
import { TargetConfigurationSection } from "@/features/target/TargetConfigurationSection";
import { ValidationBanner } from "@/components/ValidationBanner";
import { ViewportSection } from "@/layouts/ViewportSection";
import { useWorkspace } from "@/context/WorkspaceContext";
import type { Blueprint } from "@/lib/blueprints";
import { VIEWPORT_SECTIONS } from "@/types/workspace";

type BlueprintViewportProps = {
  activeBlueprint: Blueprint;
};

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

export function BlueprintViewport({ activeBlueprint }: BlueprintViewportProps) {
  const { metadata, activeBlueprintIssues } = useWorkspace();

  return (
    <main
      className="min-w-0 flex-1 overflow-y-auto bg-[var(--color-bg)]"
      aria-label="Blueprint configuration"
    >
      <div className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-5 py-3">
        <h2 className="text-sm font-semibold text-[var(--color-text)]">
          {activeBlueprint.label}
        </h2>
        <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
          sequence_order {activeBlueprint.sequenceOrder} — configure sections
          below
        </p>
        <p className="mt-1 font-mono text-xs text-[var(--color-text-subtle)]">
          {metadata.migrationId} · {metadata.clientId} · v{metadata.version}
        </p>
        {activeBlueprintIssues.length > 0 ? (
          <div className="mt-3">
            <ValidationBanner issues={activeBlueprintIssues} />
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-[var(--section-gap)] p-4 lg:p-5">
        {VIEWPORT_SECTIONS.map((section) => (
          <ViewportSection key={section.id} section={section}>
            {sectionChildren(section.id)}
          </ViewportSection>
        ))}
      </div>
    </main>
  );
}
