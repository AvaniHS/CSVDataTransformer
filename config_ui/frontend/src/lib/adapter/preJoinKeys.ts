import { adaptDerivation } from "@/lib/adapter/derivations";
import {
  preJoinKeyAsDerivationDraft,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";

/** Provisional engine field (§10.2 item 4) — not yet in config.schema.json. */
export const PRE_JOIN_DERIVATIONS_FIELD = "pre_join_derivations" as const;

export type EnginePreJoinDerivation = Record<string, unknown>;

/**
 * Adapt a pre-join key to the provisional engine shape (derivation-like).
 * Uses `variable_name` = output name; runs before joins in the intended pipeline.
 */
export function adaptPreJoinKey(
  key: BlueprintPreJoinKey,
): EnginePreJoinDerivation | null {
  return adaptDerivation(preJoinKeyAsDerivationDraft(key));
}

export function adaptPreJoinKeys(
  keys: BlueprintPreJoinKey[],
): EnginePreJoinDerivation[] {
  return keys
    .map((key) => adaptPreJoinKey(key))
    .filter((entry): entry is EnginePreJoinDerivation => entry !== null);
}
