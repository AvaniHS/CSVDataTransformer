import {
  operationSummary,
  setOperation,
  visualToAdvancedExpression,
} from "@/lib/derivations/visual";
import type { VisualOperation } from "@/types/derivations";
import {
  preJoinKeyAsDerivationDraft,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";

export function preJoinKeyOperationSummary(key: BlueprintPreJoinKey): string {
  return operationSummary(preJoinKeyAsDerivationDraft(key));
}

export function preJoinKeyVisualToAdvanced(
  key: BlueprintPreJoinKey,
): string | null {
  return visualToAdvancedExpression(preJoinKeyAsDerivationDraft(key));
}

export function setPreJoinKeyOperation(
  key: BlueprintPreJoinKey,
  operation: VisualOperation,
): BlueprintPreJoinKey {
  const next = setOperation(preJoinKeyAsDerivationDraft(key), operation);
  return {
    ...key,
    mode: next.mode,
    operation: next.operation,
    args: next.args,
    pattern: next.pattern,
    replacement: next.replacement,
    nativeCase: null,
  };
}
