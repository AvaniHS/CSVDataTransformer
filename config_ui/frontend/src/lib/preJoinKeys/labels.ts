import type { Blueprint } from "@/lib/blueprints";

/** Engine materializes pre-join keys on the root alias only. */
export function rootAliasForPreJoinKeys(blueprint: Blueprint): string {
  return blueprint.sources.rootAlias.trim() || "root";
}

/** @deprecated Prefer rootAliasForPreJoinKeys — keys always live on root. */
export function upstreamAliasBeforeJoin(
  blueprint: Blueprint,
  _beforeJoinIndex?: number,
): string {
  return rootAliasForPreJoinKeys(blueprint);
}

export function preJoinKeyPlacementLabel(
  blueprint: Blueprint,
  _keyIndex?: number,
): string {
  const alias = rootAliasForPreJoinKeys(blueprint);

  if (blueprint.joins.length === 0) {
    return `On ${alias} (before any join)`;
  }

  return `On ${alias} (before joins)`;
}
