import { adaptFilterNodes } from "@/lib/adapter/filters";
import { visualToAdvancedExpression } from "@/lib/derivations/visual";
import { hasNativeCase } from "@/types/caseDerivations";
import type { BlueprintDerivation } from "@/types/derivations";
import type { FilterNode } from "@/types/filters";
import type { JoinConditionNode } from "@/types/joins";

export type EngineDerivation = Record<string, unknown>;

/** Collapse newlines/tabs from multi-line editors into single spaces for engine JSON. */
export function normalizeExpressionWhitespace(expression: string): string {
  return expression.replace(/\s+/g, " ").trim();
}

export function adaptDerivation(
  derivation: BlueprintDerivation,
): EngineDerivation | null {
  const variableName = derivation.variableName.trim();
  if (!variableName) {
    return null;
  }

  const comment = derivation.comment.trim() || undefined;

  if (hasNativeCase(derivation) && derivation.nativeCase) {
    const branches = derivation.nativeCase.branches
      .map((branch) => adaptCaseBranch(branch.when, branch.then))
      .filter((branch): branch is { when: Record<string, unknown>; then: unknown } =>
        branch !== null,
      );
    if (branches.length === 0) {
      return null;
    }
    return {
      variable_name: variableName,
      transform_type: "CASE",
      branches,
      else: derivation.nativeCase.elseValue,
      ...(comment ? { comment } : {}),
    };
  }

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

  const expression = normalizeExpressionWhitespace(
    derivation.mode === "advanced"
      ? derivation.advancedExpression
      : visualToAdvancedExpression(derivation) ?? "",
  );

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

function adaptCaseBranch(
  when: JoinConditionNode,
  thenValue: unknown,
): { when: Record<string, unknown>; then: unknown } | null {
  const adapted = adaptFilterNodes([when as FilterNode], "pre");
  if (adapted.length !== 1) {
    return null;
  }
  const condition = adapted[0];
  if (condition.type === "expression") {
    return null;
  }
  return { when: condition, then: thenValue };
}
