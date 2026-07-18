import type { ComboboxOption } from "@/lib/combobox";
import {
  columnOptionsForScopes,
  upstreamScopesForJoin,
} from "@/lib/joins/scope";
import { rootAliasForPreJoinKeys } from "@/lib/preJoinKeys/labels";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import type { FilterNode } from "@/types/filters";
import type { JoinConditionNode } from "@/types/joins";
import { toPreJoinKeyQualifiedRef } from "@/types/preJoinKeys";

export { rootAliasForPreJoinKeys };

export function preJoinKeyQualifiedRefAt(
  blueprint: Blueprint,
  keyIndex: number,
): string | null {
  const key = blueprint.preJoinKeys[keyIndex];
  if (!key?.outputName.trim()) {
    return null;
  }
  return toPreJoinKeyQualifiedRef(
    rootAliasForPreJoinKeys(blueprint),
    key.outputName.trim(),
  );
}

/**
 * Pre-join keys visible on join ON.
 * Engine runs all `pre_join_derivations` before the join loop, so every named
 * key is available for every join (qualified as `{root_alias}.{name}`).
 */
export function preJoinKeyOptionsForJoin(
  blueprint: Blueprint,
  _joinIndex?: number,
): ComboboxOption[] {
  const options: ComboboxOption[] = [];

  (blueprint.preJoinKeys ?? []).forEach((key, index) => {
    const ref = preJoinKeyQualifiedRefAt(blueprint, index);
    if (!ref) {
      return;
    }
    options.push({
      value: ref,
      label: `${ref} (pre-join key)`,
      keywords: `${key.outputName} pre-join key`,
    });
  });

  return options;
}

/** Pre-join key outputs (first) + upstream columns for Match / Compound left operands. */
export function joinLeftOperandOptions(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
  joinIndex: number,
): ComboboxOption[] {
  const columns = columnOptionsForScopes(
    upstreamScopesForJoin(blueprint, joinIndex),
    sourceFiles,
  );
  // Keys first so they are not buried under long column lists.
  return [...preJoinKeyOptionsForJoin(blueprint, joinIndex), ...columns];
}

/**
 * All qualified columns valid on either side of join ON (step 64 / samples).
 *
 * Match-columns UX prefers upstream→joined, but compound ON (and engine samples)
 * may put the joined alias on the left — e.g. ``reg.region_name IS_NOT_NULL`` or
 * ``dept.name LIKE …``.
 */
export function joinOnOperandOptions(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
  joinIndex: number,
  join: { alias: string; sourceFileId: string },
): ComboboxOption[] {
  const upstream = joinLeftOperandOptions(blueprint, sourceFiles, joinIndex);
  const joined =
    join.sourceFileId && join.alias.trim()
      ? columnOptionsForScopes(
          [{ alias: join.alias.trim(), sourceFileId: join.sourceFileId }],
          sourceFiles,
        )
      : [];

  const byValue = new Map<string, ComboboxOption>();
  for (const option of [...upstream, ...joined]) {
    byValue.set(option.value, option);
  }
  return [...byValue.values()];
}

/** Collect qualified column refs used on the left of join predicates. */
export function collectJoinLeftColumnRefs(
  conditions: JoinConditionNode[],
): string[] {
  const refs: string[] = [];

  const walk = (nodes: FilterNode[]) => {
    for (const node of nodes) {
      if (node.kind === "group") {
        walk(node.conditions);
        continue;
      }
      if (node.kind === "predicate" && node.left.trim()) {
        refs.push(node.left.trim());
      }
    }
  };

  walk(conditions);
  return refs;
}

export function joinLeftRefsAreValid(
  conditions: JoinConditionNode[],
  allowedLeft: ReadonlySet<string>,
): boolean {
  return collectJoinLeftColumnRefs(conditions).every((ref) =>
    allowedLeft.has(ref),
  );
}

/**
 * Named pre-join keys referenced in ON but not present in the key list
 * (deleted/renamed). All defined keys are available at every join index.
 */
export function findUnavailablePreJoinKeyRefs(
  blueprint: Blueprint,
  joinIndex: number,
  conditions: JoinConditionNode[],
): string[] {
  const available = new Set(
    preJoinKeyOptionsForJoin(blueprint, joinIndex).map((option) => option.value),
  );

  const missing: string[] = [];
  for (const ref of collectJoinLeftColumnRefs(conditions)) {
    // Only flag refs that look like current/former pre-join outputs:
    // they use the root alias and match a known key name, or were listed.
    if (!available.has(ref) && isKnownPreJoinKeyRef(blueprint, ref)) {
      missing.push(ref);
    }
  }
  return missing;
}

function isKnownPreJoinKeyRef(blueprint: Blueprint, ref: string): boolean {
  const named = new Set(
    (blueprint.preJoinKeys ?? [])
      .map((_, index) => preJoinKeyQualifiedRefAt(blueprint, index))
      .filter((value): value is string => Boolean(value)),
  );
  return named.has(ref);
}
