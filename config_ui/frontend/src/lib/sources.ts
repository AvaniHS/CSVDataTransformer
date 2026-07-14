import type { Blueprint } from "@/lib/blueprints";
import type { BlueprintSourcesConfig } from "@/types/sources";

export function updateBlueprintSources(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (sources: BlueprintSourcesConfig) => BlueprintSourcesConfig,
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, sources: updater(blueprint.sources) }
      : blueprint,
  );
}
