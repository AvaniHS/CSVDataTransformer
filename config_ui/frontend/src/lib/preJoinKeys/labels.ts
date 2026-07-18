import type { Blueprint } from "@/lib/blueprints";
import { beforeJoinIndexForKeyIndex } from "@/types/preJoinKeys";

export function upstreamAliasBeforeJoin(
  blueprint: Blueprint,
  beforeJoinIndex: number,
): string {
  if (beforeJoinIndex <= 0) {
    return blueprint.sources.rootAlias.trim() || "root";
  }

  const priorJoin = blueprint.joins[beforeJoinIndex - 1];
  return priorJoin?.alias.trim() || `join_${beforeJoinIndex}`;
}

export function preJoinKeyPlacementLabel(
  blueprint: Blueprint,
  keyIndex: number,
): string {
  const beforeJoinIndex = beforeJoinIndexForKeyIndex(keyIndex);
  const alias = upstreamAliasBeforeJoin(blueprint, beforeJoinIndex);

  if (blueprint.joins.length === 0) {
    return `On ${alias} (before any join)`;
  }

  if (beforeJoinIndex >= blueprint.joins.length) {
    return `On ${alias} (after all joins)`;
  }

  const joinFile = blueprint.joins[beforeJoinIndex]?.alias.trim();
  return joinFile
    ? `Before join ${beforeJoinIndex + 1} (${alias})`
    : `Before join ${beforeJoinIndex + 1}`;
}
