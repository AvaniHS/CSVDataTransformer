import type { ComboboxOption } from "@/lib/combobox";
import {
  columnOptionsForScopes,
  upstreamScopesForJoin,
} from "@/lib/joins/scope";
import { upstreamAliasBeforeJoin } from "@/lib/preJoinKeys/labels";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import type { FilterNode } from "@/types/filters";
import type { JoinConditionNode } from "@/types/joins";
import {
  beforeJoinIndexForKeyIndex,
  toPreJoinKeyQualifiedRef,
} from "@/types/preJoinKeys";

export function preJoinKeyQualifiedRefAt(
  blueprint: Blueprint,
  keyIndex: number,
): string | null {
  const key = blueprint.preJoinKeys[keyIndex];
  if (!key?.outputName.trim()) {
    return null;
  }
  const alias = upstreamAliasBeforeJoin(
    blueprint,
    beforeJoinIndexForKeyIndex(keyIndex),
  );
  return toPreJoinKeyQualifiedRef(alias, key.outputName.trim());
}

/**
 * Pre-join keys visible to join ON at `joinIndex`.
 * A key is available when it materializes at or before this join's slot.
 */
export function preJoinKeyOptionsForJoin(
  blueprint: Blueprint,
  joinIndex: number,
): ComboboxOption[] {
  const options: ComboboxOption[] = [];

  (blueprint.preJoinKeys ?? []).forEach((key, index) => {
    const beforeJoinIndex = beforeJoinIndexForKeyIndex(index);
    if (beforeJoinIndex > joinIndex) {
      return;
    }
    const ref = preJoinKeyQualifiedRefAt(blueprint, index);
    if (!ref) {
      return;
    }
    options.push({
      value: ref,
      label: `${ref} (pre-join key)`,
      keywords: key.outputName,
    });
  });

  return options;
}

/** Upstream columns + pre-join key outputs for Match / Compound left operands. */
export function joinLeftOperandOptions(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
  joinIndex: number,
): ComboboxOption[] {
  const columns = columnOptionsForScopes(
    upstreamScopesForJoin(blueprint, joinIndex),
    sourceFiles,
  );
  return [...columns, ...preJoinKeyOptionsForJoin(blueprint, joinIndex)];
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
 * Named pre-join keys referenced in ON but not available at this join index
 * (missing, renamed, or defined after this join).
 */
export function findUnavailablePreJoinKeyRefs(
  blueprint: Blueprint,
  joinIndex: number,
  conditions: JoinConditionNode[],
): string[] {
  const available = new Set(
    preJoinKeyOptionsForJoin(blueprint, joinIndex).map((option) => option.value),
  );
  const allNamedKeys = new Set(
    (blueprint.preJoinKeys ?? [])
      .map((_, index) => preJoinKeyQualifiedRefAt(blueprint, index))
      .filter((ref): ref is string => Boolean(ref)),
  );

  const missing: string[] = [];
  for (const ref of collectJoinLeftColumnRefs(conditions)) {
    if (!allNamedKeys.has(ref)) {
      continue;
    }
    if (!available.has(ref)) {
      missing.push(ref);
    }
  }
  return missing;
}
