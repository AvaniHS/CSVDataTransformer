import type { Blueprint } from "@/lib/blueprints";
import type { BlueprintJoin } from "@/types/joins";

export function updateBlueprintJoins(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (joins: BlueprintJoin[]) => BlueprintJoin[],
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, joins: updater(blueprint.joins) }
      : blueprint,
  );
}

export function updateBlueprintJoin(
  blueprints: Blueprint[],
  blueprintId: string,
  joinId: string,
  updater: (join: BlueprintJoin) => BlueprintJoin,
): Blueprint[] {
  return updateBlueprintJoins(blueprints, blueprintId, (joins) =>
    joins.map((join) => (join.id === joinId ? updater(join) : join)),
  );
}
