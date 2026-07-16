import {
  defaultBlueprintTargetConfig,
  type BlueprintTargetConfig,
} from "@/types/target";
import {
  defaultBlueprintSourcesConfig,
  type BlueprintSourcesConfig,
} from "@/types/sources";
import type { FilterNode } from "@/types/filters";
import type { BlueprintJoin } from "@/types/joins";
import type { BlueprintDerivation } from "@/types/derivations";
import type { BlueprintMapping } from "@/types/mappings";
import type { BlueprintPreJoinKey } from "@/types/preJoinKeys";

export type Blueprint = {
  /** Stable UI key. */
  id: string;
  /** Engine `blueprint_id` (set in adapter on export). */
  blueprintId: string;
  /** Sidebar display label. */
  label: string;
  /** 1-based execution order — recalculated on reorder. */
  sequenceOrder: number;
  target: BlueprintTargetConfig;
  sources: BlueprintSourcesConfig;
  /** Root-table pre-filters — maps to `blueprint.pre_filters`. */
  rootPreFilters: FilterNode[];
  /**
   * Pre-filters for included (non-root) sources that do not yet have a join.
   * Keyed by session source file id. Attached to `joins[].preFilters` on join
   * create / moved back when a join is deleted (step 39).
   */
  pendingSourcePreFilters: Record<string, FilterNode[]>;
  /** Sequential joins — maps to `sources.joins[]`. */
  joins: BlueprintJoin[];
  /** Upstream computed keys before merge — maps to `pre_join_derivations[]` (§5.3.4). */
  preJoinKeys: BlueprintPreJoinKey[];
  /** Calculated fields — maps to `derivations[]`. */
  derivations: BlueprintDerivation[];
  /** Target-column filters after mapping — maps to `post_filters`. */
  postFilters: FilterNode[];
  /** Output column mappings — maps to `mappings[]`. */
  mappings: BlueprintMapping[];
};

export function reindexBlueprintSequence(blueprints: Blueprint[]): Blueprint[] {
  return blueprints.map((blueprint, index) => ({
    ...blueprint,
    sequenceOrder: index + 1,
  }));
}

export function createBlueprint(label?: string): Blueprint {
  const id = crypto.randomUUID();
  return {
    id,
    blueprintId: `bp_${id.slice(0, 8)}`,
    label: label ?? "New blueprint",
    sequenceOrder: 0,
    target: defaultBlueprintTargetConfig(),
    sources: defaultBlueprintSourcesConfig(),
    rootPreFilters: [],
    pendingSourcePreFilters: {},
    joins: [],
    preJoinKeys: [],
    derivations: [],
    postFilters: [],
    mappings: [],
  };
}

export function cloneBlueprintLabel(label: string): string {
  const copySuffix = " (copy)";
  if (label.endsWith(copySuffix)) {
    return `${label.slice(0, -copySuffix.length)} (copy 2)`;
  }
  if (label.includes("(copy")) {
    return `${label} +`;
  }
  return `${label}${copySuffix}`;
}

/** Normalize a user-edited blueprint display name (non-empty). */
export function normalizeBlueprintLabel(
  label: string,
  fallback = "Blueprint",
): string {
  const trimmed = label.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function renameBlueprintInList(
  blueprints: Blueprint[],
  id: string,
  label: string,
): Blueprint[] {
  return blueprints.map((blueprint) => {
    if (blueprint.id !== id) {
      return blueprint;
    }
    return {
      ...blueprint,
      label: normalizeBlueprintLabel(label, blueprint.label),
    };
  });
}
