import { adaptDerivation } from "@/lib/adapter/derivations";
import {
  preJoinKeyAsDerivationDraft,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";

/** Official engine field — `docs/REQUIREMENTS.md` §2.3.5 / Phase 9.21. */
export const PRE_JOIN_DERIVATIONS_FIELD = "pre_join_derivations" as const;

export type EnginePreJoinDerivation = Record<string, unknown>;

/**
 * Adapt a pre-join key to the engine `pre_join_derivations[]` shape (derivation-like).
 * Uses `variable_name` = output name; runs before joins in the pipeline.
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
