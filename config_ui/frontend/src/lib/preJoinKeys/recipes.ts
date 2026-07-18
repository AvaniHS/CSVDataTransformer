import type { BlueprintPreJoinKey } from "@/types/preJoinKeys";
import {
  nullZeroDefaultCase,
  parseCaseScalar,
} from "@/types/caseDerivations";

export type PreJoinKeyRecipeId = "null_zero_default" | "coalesce_default";

export type PreJoinKeyRecipe = {
  id: PreJoinKeyRecipeId;
  label: string;
  description: string;
};

export const PRE_JOIN_KEY_RECIPES: PreJoinKeyRecipe[] = [
  {
    id: "null_zero_default",
    label: "Null or zero → default",
    description:
      "Native CASE: null or zero → default, else keep column (step 61)",
  },
  {
    id: "coalesce_default",
    label: "COALESCE-style default",
    description: "Use default when column is null (fillna expression)",
  },
];

/** @deprecated Prefer nullZeroDefaultCase — kept for display/tests of EXPRESSION form. */
export function nullZeroDefaultExpression(
  column: string,
  defaultLiteral = "1",
): string {
  const col = column.trim() || "alias.column";
  const value = parseCaseScalar(defaultLiteral);
  return `${col}.fillna(${JSON.stringify(value)}).replace(0, ${JSON.stringify(value)})`;
}

export function coalesceDefaultExpression(
  column: string,
  defaultLiteral = "1",
): string {
  const col = column.trim() || "alias.column";
  return `${col}.fillna(${defaultLiteral})`;
}

/** Apply a recipe starter onto a draft key (switches to Advanced + CASE_WHEN). */
export function applyPreJoinKeyRecipe(
  draft: BlueprintPreJoinKey,
  recipeId: PreJoinKeyRecipeId,
  preferredColumn: string,
): BlueprintPreJoinKey {
  const column = preferredColumn.trim();

  if (recipeId === "coalesce_default") {
    return {
      ...draft,
      mode: "advanced",
      operation: "CASE_WHEN",
      advancedExpression: coalesceDefaultExpression(column),
      nativeCase: null,
      args: [],
    };
  }

  return {
    ...draft,
    mode: "advanced",
    operation: "CASE_WHEN",
    advancedExpression: "",
    nativeCase: nullZeroDefaultCase(column),
    args: [],
  };
}
