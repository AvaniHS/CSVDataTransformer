import type { Blueprint } from "@/lib/blueprints";
import type { FilterNode } from "@/types/filters";

export function updateBlueprintRootPreFilters(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (filters: FilterNode[]) => FilterNode[],
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, rootPreFilters: updater(blueprint.rootPreFilters) }
      : blueprint,
  );
}
