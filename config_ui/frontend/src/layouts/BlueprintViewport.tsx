import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { ValidationBanner } from "@/components/ValidationBanner";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/context/WorkspaceContext";
import { DerivationsSection } from "@/features/derivations/DerivationsSection";
import { JoinsSection } from "@/features/joins/JoinsSection";
import { MappingGridSection } from "@/features/mappings/MappingGridSection";
import { PostFiltersSection } from "@/features/post-filters/PostFiltersSection";
import { PreJoinKeysSection } from "@/features/pre-join-keys/PreJoinKeysSection";
import { PreFiltersSection } from "@/features/pre-filters/PreFiltersSection";
import { SourcesConfigurationSection } from "@/features/sources/SourcesConfigurationSection";
import { TargetConfigurationSection } from "@/features/target/TargetConfigurationSection";
import type { Blueprint } from "@/lib/blueprints";
import {
  findAdjacentUnlockedStep,
  listStepStatuses,
  resolveActiveStep,
} from "@/lib/blueprintSteps";
import { BlueprintStepNavigator } from "@/layouts/BlueprintStepNavigator";
import type { PreJoinKeyRecipeId } from "@/lib/preJoinKeys/recipes";
import {
  VIEWPORT_SECTIONS,
  type ViewportSectionId,
} from "@/types/workspace";
import type { ValidationSection } from "@/types/validation";

type BlueprintViewportProps = {
  activeBlueprint: Blueprint;
};

type SectionExtras = {
  pendingPreJoinRecipe: PreJoinKeyRecipeId | null;
  onRequestPreJoinKeyRecipe: () => void;
  onConsumePreJoinRecipe: () => void;
};

function sectionChildren(sectionId: ViewportSectionId, extras: SectionExtras) {
  if (sectionId === "target") {
    return <TargetConfigurationSection />;
  }
  if (sectionId === "sources") {
    return <SourcesConfigurationSection />;
  }
  if (sectionId === "pre-filters") {
    return <PreFiltersSection />;
  }
  if (sectionId === "pre-join-keys") {
    return (
      <PreJoinKeysSection
        pendingRecipeId={extras.pendingPreJoinRecipe}
        onPendingRecipeConsumed={extras.onConsumePreJoinRecipe}
      />
    );
  }
  if (sectionId === "joins") {
    return (
      <JoinsSection
        onRequestPreJoinKeyRecipe={extras.onRequestPreJoinKeyRecipe}
      />
    );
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
  return null;
}

/**
 * Main blueprint configuration surface (§4.3 / step 38).
 * Single active step + navigator + Prev/Next.
 */
export function BlueprintViewport({ activeBlueprint }: BlueprintViewportProps) {
  const { activeBlueprintIssues } = useWorkspace();
  const [stepByBlueprint, setStepByBlueprint] = useState<
    Record<string, ViewportSectionId>
  >({});
  const [pendingPreJoinRecipe, setPendingPreJoinRecipe] =
    useState<PreJoinKeyRecipeId | null>(null);

  const preferredStep = stepByBlueprint[activeBlueprint.id];
  const currentStepId = useMemo(
    () => resolveActiveStep(preferredStep, activeBlueprint),
    [preferredStep, activeBlueprint],
  );

  useEffect(() => {
    if (preferredStep !== currentStepId) {
      setStepByBlueprint((current) => ({
        ...current,
        [activeBlueprint.id]: currentStepId,
      }));
    }
  }, [activeBlueprint.id, currentStepId, preferredStep]);

  const stepStatuses = useMemo(
    () => listStepStatuses(activeBlueprint),
    [activeBlueprint],
  );

  const currentSection =
    VIEWPORT_SECTIONS.find((section) => section.id === currentStepId) ??
    VIEWPORT_SECTIONS[0];

  const previousStepId = findAdjacentUnlockedStep(
    currentStepId,
    activeBlueprint,
    -1,
  );
  const nextStepId = findAdjacentUnlockedStep(
    currentStepId,
    activeBlueprint,
    1,
  );

  function selectStep(stepId: ViewportSectionId) {
    setStepByBlueprint((current) => ({
      ...current,
      [activeBlueprint.id]: stepId,
    }));
  }

  const requestPreJoinKeyRecipe = () => {
    setPendingPreJoinRecipe("null_zero_default");
    selectStep("pre-join-keys");
  };

  return (
    <main
      className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--color-bg)]"
      aria-label="Blueprint configuration"
    >
      <div className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-2">
        <div className="flex min-w-0 items-baseline gap-x-2">
          <h2 className="truncate text-sm font-semibold text-[var(--color-text)]">
            {activeBlueprint.label}
          </h2>
          <p className="min-w-0 truncate text-xs text-[var(--color-text-muted)]">
            <span className="text-[var(--color-text-subtle)]">#</span>
            {activeBlueprint.sequenceOrder}
            <span className="mx-1.5 text-[var(--color-text-subtle)]" aria-hidden>
              ·
            </span>
            {currentSection.title}
          </p>
        </div>
        {activeBlueprintIssues.length > 0 ? (
          <div className="mt-2 max-w-3xl">
            <ValidationBanner
              issues={activeBlueprintIssues}
              focusSection={currentStepId as ValidationSection}
            />
          </div>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1">
        <BlueprintStepNavigator
          steps={stepStatuses}
          currentStepId={currentStepId}
          onSelectStep={selectStep}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!previousStepId}
              onClick={() => {
                if (previousStepId) {
                  selectStep(previousStepId);
                }
              }}
              title={
                previousStepId
                  ? "Go to previous unlocked step"
                  : "No previous unlocked step"
              }
            >
              <ChevronLeft className="size-4" aria-hidden />
              Previous
            </Button>
            <p className="truncate text-center text-xs font-medium text-[var(--color-text)]">
              {currentSection.title}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!nextStepId}
              onClick={() => {
                if (nextStepId) {
                  selectStep(nextStepId);
                }
              }}
              title={
                nextStepId
                  ? "Go to next unlocked step"
                  : "No next unlocked step"
              }
            >
              Next
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-5">
            <section
              aria-labelledby={`step-heading-${currentSection.id}`}
              className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]"
            >
              <header className="border-b border-[var(--color-border-subtle)] px-4 py-3">
                <h3
                  id={`step-heading-${currentSection.id}`}
                  className="text-sm font-semibold text-[var(--color-text)]"
                >
                  {currentSection.title}
                </h3>
                <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
                  {
                    stepStatuses.find((step) => step.id === currentStepId)
                      ?.summary
                  }
                </p>
              </header>
              <div className="px-4 py-4 text-sm text-[var(--color-text-muted)]">
                {sectionChildren(currentStepId, {
                  pendingPreJoinRecipe,
                  onRequestPreJoinKeyRecipe: requestPreJoinKeyRecipe,
                  onConsumePreJoinRecipe: () => setPendingPreJoinRecipe(null),
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
