import type { Blueprint } from "@/lib/blueprints";
import type { FilterNode } from "@/types/filters";

export function updateBlueprintPostFilters(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (filters: FilterNode[]) => FilterNode[],
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, postFilters: updater(blueprint.postFilters) }
      : blueprint,
  );
}
