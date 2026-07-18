import type { Blueprint } from "@/lib/blueprints";
import {
  VIEWPORT_SECTION_IDS,
  VIEWPORT_SECTIONS,
  type ViewportSectionId,
} from "@/types/workspace";

export type StepGate = {
  unlocked: boolean;
  /** Shown when locked — explains what to finish first. */
  lockReason?: string;
};

export type StepStatus = StepGate & {
  /** Quiet “configured enough” affordance for the navigator. */
  ready: boolean;
  summary: string;
};

function hasRootSource(blueprint: Blueprint): boolean {
  return Boolean(blueprint.sources.rootSourceFileId?.trim());
}

function hasTargetColumns(blueprint: Blueprint): boolean {
  return blueprint.target.columns.length > 0;
}

/** Prerequisite gates for the single-step navigator (§4.3). */
export function getStepGate(
  stepId: ViewportSectionId,
  blueprint: Blueprint,
): StepGate {
  if (stepId === "target" || stepId === "sources") {
    return { unlocked: true };
  }

  if (
    stepId === "pre-filters" ||
    stepId === "pre-join-keys" ||
    stepId === "joins" ||
    stepId === "derivations"
  ) {
    if (!hasRootSource(blueprint)) {
      return {
        unlocked: false,
        lockReason: "Select a root source in Sources first.",
      };
    }
    return { unlocked: true };
  }

  if (stepId === "post-filters") {
    // After Mapping in the navigator (step 40) — same prerequisites as Mapping.
    if (!hasRootSource(blueprint) && !hasTargetColumns(blueprint)) {
      return {
        unlocked: false,
        lockReason:
          "Select a root source and add target columns (then map) before post-filters.",
      };
    }
    if (!hasRootSource(blueprint)) {
      return {
        unlocked: false,
        lockReason: "Select a root source in Sources first.",
      };
    }
    if (!hasTargetColumns(blueprint)) {
      return {
        unlocked: false,
        lockReason: "Add at least one target column in Target first.",
      };
    }
    return { unlocked: true };
  }

  if (stepId === "mapping") {
    if (!hasRootSource(blueprint) && !hasTargetColumns(blueprint)) {
      return {
        unlocked: false,
        lockReason:
          "Select a root source and add target columns before mapping.",
      };
    }
    if (!hasRootSource(blueprint)) {
      return {
        unlocked: false,
        lockReason: "Select a root source in Sources first.",
      };
    }
    if (!hasTargetColumns(blueprint)) {
      return {
        unlocked: false,
        lockReason: "Add at least one target column in Target first.",
      };
    }
    return { unlocked: true };
  }

  return { unlocked: true };
}

export function getStepSummary(
  stepId: ViewportSectionId,
  blueprint: Blueprint,
): string {
  if (stepId === "target") {
    const cols = blueprint.target.columns.length;
    const name = blueprint.target.fileName.trim();
    if (!name && cols === 0) {
      return "Not configured";
    }
    return [name || "unnamed output", `${cols} column${cols === 1 ? "" : "s"}`]
      .filter(Boolean)
      .join(" · ");
  }
  if (stepId === "sources") {
    if (!hasRootSource(blueprint)) {
      return "No root source";
    }
    const root = blueprint.sources.rootAlias.trim() || "root";
    const included = blueprint.sources.includedSourceFileIds.length;
    return `${root} · ${included} file${included === 1 ? "" : "s"}`;
  }
  if (stepId === "pre-filters") {
    const pendingCount = Object.values(
      blueprint.pendingSourcePreFilters ?? {},
    ).reduce((sum, filters) => sum + filters.length, 0);
    const joinCount = blueprint.joins.reduce(
      (sum, join) => sum + join.preFilters.length,
      0,
    );
    const n = blueprint.rootPreFilters.length + joinCount + pendingCount;
    return `${n} rule${n === 1 ? "" : "s"}`;
  }
  if (stepId === "pre-join-keys") {
    const n = blueprint.preJoinKeys.length;
    return `${n} key${n === 1 ? "" : "s"}`;
  }
  if (stepId === "joins") {
    const n = blueprint.joins.length;
    return `${n} join${n === 1 ? "" : "s"}`;
  }
  if (stepId === "derivations") {
    const n = blueprint.derivations.length;
    return `${n} derivation${n === 1 ? "" : "s"}`;
  }
  if (stepId === "post-filters") {
    const n = blueprint.postFilters.length;
    return `${n} rule${n === 1 ? "" : "s"}`;
  }
  if (stepId === "mapping") {
    const n = blueprint.mappings.length;
    return `${n} mapping${n === 1 ? "" : "s"}`;
  }
  return "";
}

function isStepReady(stepId: ViewportSectionId, blueprint: Blueprint): boolean {
  if (stepId === "target") {
    return hasTargetColumns(blueprint);
  }
  if (stepId === "sources") {
    return hasRootSource(blueprint);
  }
  if (stepId === "pre-filters") {
    if (blueprint.rootPreFilters.length > 0) {
      return true;
    }
    if (blueprint.joins.some((join) => join.preFilters.length > 0)) {
      return true;
    }
    return Object.values(blueprint.pendingSourcePreFilters ?? {}).some(
      (filters) => filters.length > 0,
    );
  }
  if (stepId === "pre-join-keys") {
    return blueprint.preJoinKeys.length > 0;
  }
  if (stepId === "joins") {
    return blueprint.joins.length > 0;
  }
  if (stepId === "derivations") {
    return blueprint.derivations.length > 0;
  }
  if (stepId === "post-filters") {
    return blueprint.postFilters.length > 0;
  }
  if (stepId === "mapping") {
    return blueprint.mappings.length > 0;
  }
  return false;
}

export function getStepStatus(
  stepId: ViewportSectionId,
  blueprint: Blueprint,
): StepStatus {
  const gate = getStepGate(stepId, blueprint);
  return {
    ...gate,
    ready: gate.unlocked && isStepReady(stepId, blueprint),
    summary: getStepSummary(stepId, blueprint),
  };
}

export function listStepStatuses(blueprint: Blueprint): Array<
  StepStatus & { id: ViewportSectionId; title: string }
> {
  return VIEWPORT_SECTIONS.map((section) => ({
    id: section.id,
    title: section.title,
    ...getStepStatus(section.id, blueprint),
  }));
}

export function isStepUnlocked(
  stepId: ViewportSectionId,
  blueprint: Blueprint,
): boolean {
  return getStepGate(stepId, blueprint).unlocked;
}

/** Nearest unlocked step at or before `preferred` (fallback: first unlocked). */
export function resolveActiveStep(
  preferred: ViewportSectionId | undefined,
  blueprint: Blueprint,
): ViewportSectionId {
  if (preferred && isStepUnlocked(preferred, blueprint)) {
    return preferred;
  }

  if (preferred) {
    const preferredIndex = VIEWPORT_SECTION_IDS.indexOf(preferred);
    for (let i = preferredIndex; i >= 0; i -= 1) {
      const id = VIEWPORT_SECTION_IDS[i];
      if (isStepUnlocked(id, blueprint)) {
        return id;
      }
    }
  }

  for (const id of VIEWPORT_SECTION_IDS) {
    if (isStepUnlocked(id, blueprint)) {
      return id;
    }
  }

  return "target";
}

export function findAdjacentUnlockedStep(
  current: ViewportSectionId,
  blueprint: Blueprint,
  direction: -1 | 1,
): ViewportSectionId | null {
  const index = VIEWPORT_SECTION_IDS.indexOf(current);
  if (index === -1) {
    return null;
  }

  let cursor = index + direction;
  while (cursor >= 0 && cursor < VIEWPORT_SECTION_IDS.length) {
    const id = VIEWPORT_SECTION_IDS[cursor];
    if (isStepUnlocked(id, blueprint)) {
      return id;
    }
    cursor += direction;
  }

  return null;
}
