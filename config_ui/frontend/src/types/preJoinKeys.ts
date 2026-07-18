/** Pre-join computed key models — adapter maps to engine `pre_join_derivations[]` (§5.3.4). */

import {
  cloneNativeCase,
  type NativeCaseSpec,
} from "@/types/caseDerivations";
import type {
  DerivationMode,
  VisualOperation,
} from "@/types/derivations";
import {
  defaultArgsForOperation,
  type BlueprintDerivation,
} from "@/types/derivations";

export type BlueprintPreJoinKey = {
  id: string;
  /** Materialized as `alias.outputName` on the upstream working dataset. */
  outputName: string;
  mode: DerivationMode;
  operation: VisualOperation;
  args: string[];
  pattern: string;
  replacement: string;
  advancedExpression: string;
  comment: string;
  /** Engine-native CASE payload (step 61). */
  nativeCase: NativeCaseSpec | null;
};

export function createBlueprintPreJoinKey(): BlueprintPreJoinKey {
  return {
    id: crypto.randomUUID(),
    outputName: "",
    mode: "visual",
    operation: "CONCAT",
    args: defaultArgsForOperation("CONCAT"),
    pattern: "",
    replacement: "",
    advancedExpression: "",
    comment: "",
    nativeCase: null,
  };
}

export function clonePreJoinKeys(
  keys: BlueprintPreJoinKey[],
): BlueprintPreJoinKey[] {
  return keys.map((key) => ({
    ...key,
    id: crypto.randomUUID(),
    args: [...key.args],
    nativeCase: cloneNativeCase(key.nativeCase),
  }));
}

/** List index maps to pipeline slot: before join at the same index. */
export function beforeJoinIndexForKeyIndex(keyIndex: number): number {
  return keyIndex;
}

export function toPreJoinKeyQualifiedRef(
  alias: string,
  outputName: string,
): string {
  return `${alias}.${outputName}`;
}

/** Shape shared with derivations for step 47 builder reuse. */
export function preJoinKeyAsDerivationDraft(
  key: BlueprintPreJoinKey,
): BlueprintDerivation {
  return {
    id: key.id,
    variableName: key.outputName,
    mode: key.mode,
    operation: key.operation,
    args: [...key.args],
    pattern: key.pattern,
    replacement: key.replacement,
    advancedExpression: key.advancedExpression,
    comment: key.comment,
    nativeCase: cloneNativeCase(key.nativeCase),
  };
}
