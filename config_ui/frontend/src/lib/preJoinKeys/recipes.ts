import type { BlueprintPreJoinKey } from "@/types/preJoinKeys";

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
      "CASE WHEN column IS NULL OR column = 0 THEN default ELSE column",
  },
  {
    id: "coalesce_default",
    label: "COALESCE-style default",
    description: "Use default when column is null (fillna)",
  },
];

export function nullZeroDefaultExpression(
  column: string,
  defaultLiteral = "1",
): string {
  const col = column.trim() || "alias.column";
  return `CASE WHEN ${col}.isna() | (${col} == 0) THEN ${defaultLiteral} ELSE ${col} END`;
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
      args: [],
    };
  }

  return {
    ...draft,
    mode: "advanced",
    operation: "CASE_WHEN",
    advancedExpression: nullZeroDefaultExpression(column),
    args: [],
  };
}
