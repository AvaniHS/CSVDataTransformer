import type { Blueprint } from "@/lib/blueprints";
import type { BlueprintDerivation } from "@/types/derivations";

export function updateBlueprintDerivations(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (derivations: BlueprintDerivation[]) => BlueprintDerivation[],
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, derivations: updater(blueprint.derivations) }
      : blueprint,
  );
}
