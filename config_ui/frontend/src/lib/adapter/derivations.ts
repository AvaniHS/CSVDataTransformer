import { visualToAdvancedExpression } from "@/lib/derivations/visual";
import type { BlueprintDerivation } from "@/types/derivations";

export type EngineDerivation = Record<string, unknown>;

export function adaptDerivation(
  derivation: BlueprintDerivation,
): EngineDerivation | null {
  const variableName = derivation.variableName.trim();
  if (!variableName) {
    return null;
  }

  const comment = derivation.comment.trim() || undefined;

  if (derivation.operation === "REGEXP_REPLACE" && derivation.mode === "visual") {
    const source = derivation.args[0]?.trim() ?? "";
    if (!source) {
      return null;
    }
    return {
      variable_name: variableName,
      transform_type: "REGEXP_REPLACE",
      source,
      pattern: derivation.pattern,
      replacement: derivation.replacement,
      ...(comment ? { comment } : {}),
    };
  }

  const expression =
    derivation.mode === "advanced"
      ? derivation.advancedExpression.trim()
      : visualToAdvancedExpression(derivation)?.trim() ?? "";

  if (!expression) {
    return null;
  }

  return {
    variable_name: variableName,
    transform_type: "EXPRESSION",
    expression,
    ...(comment ? { comment } : {}),
  };
}
