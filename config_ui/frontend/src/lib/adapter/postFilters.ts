import { adaptFilterNodes } from "@/lib/adapter/filters";
import type { EngineFilterItem } from "@/lib/adapter/filters";
import type { FilterNode } from "@/types/filters";

/**
 * Dual-form post_filters (step **58** / engine **9.4**) with frozen dialect
 * (step **59**): preserve predicate, nested group, and expression nodes using
 * bare target column names only.
 */
export function adaptPostFilterNodes(nodes: FilterNode[]): EngineFilterItem[] {
  return adaptFilterNodes(nodes, "post");
}
