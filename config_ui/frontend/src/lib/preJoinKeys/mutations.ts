import type { Blueprint } from "@/lib/blueprints";
import type { BlueprintPreJoinKey } from "@/types/preJoinKeys";

export function updateBlueprintPreJoinKeys(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (keys: BlueprintPreJoinKey[]) => BlueprintPreJoinKey[],
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, preJoinKeys: updater(blueprint.preJoinKeys) }
      : blueprint,
  );
}
