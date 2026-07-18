import type { Blueprint } from "@/lib/blueprints";
import type { BlueprintTargetConfig } from "@/types/target";

export function updateBlueprintTarget(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (target: BlueprintTargetConfig) => BlueprintTargetConfig,
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, target: updater(blueprint.target) }
      : blueprint,
  );
}
