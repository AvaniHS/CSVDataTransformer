import {
  createFilterGroup,
  createFilterPredicate,
  NULL_FILTER_OPERATORS,
  type FilterGroup,
  type FilterPredicate,
  type FilterOperator,
} from "@/types/filters";
import type { JoinConditionNode } from "@/types/joins";

export type JoinOnMode = "match_columns" | "compound";

export type JoinKeyPair = {
  id: string;
  left: string;
  right: string;
};

export type NullZeroDefaultKey = {
  upstreamColumn: string;
  joinedColumn: string;
  defaultLiteral: string;
  treatZeroAsMissing: boolean;
};

export type JoinOnRecipeId =
  | "single_key"
  | "two_key_and"
  | "alternate_or"
  | "null_zero_default";

export type JoinOnRecipe = {
  id: JoinOnRecipeId;
  label: string;
  description: string;
  /** Opens Pre-join keys builder (step 50) instead of inserting ON conditions. */
  opensPreJoinKeys?: boolean;
};

export const JOIN_ON_RECIPES: JoinOnRecipe[] = [
  {
    id: "single_key",
    label: "Single key",
    description: "One upstream column equals one joined column.",
  },
  {
    id: "two_key_and",
    label: "Two-key AND",
    description: "Both keys must match (implicit AND).",
  },
  {
    id: "alternate_or",
    label: "Alternate key OR",
    description: "Match on either key column pair.",
  },
  {
    id: "null_zero_default",
    label: "Null or zero → default id",
    description:
      "Opens Pre-join keys with a CASE_WHEN starter — then join on the computed column.",
    opensPreJoinKeys: true,
  },
];

export function createJoinKeyPair(left = "", right = ""): JoinKeyPair {
  return { id: crypto.randomUUID(), left, right };
}

export function isMergeKeyPredicate(node: FilterPredicate): boolean {
  return (
    node.operator === "==" &&
    node.rightType === "column" &&
    node.left.trim().length > 0 &&
    node.right.trim().length > 0
  );
}

function isPredicate(node: JoinConditionNode): node is FilterPredicate {
  return node.kind === "predicate";
}

function isGroup(node: JoinConditionNode): node is FilterGroup {
  return node.kind === "group";
}

export function hasMergeKey(conditions: JoinConditionNode[]): boolean {
  for (const node of conditions) {
    if (isPredicate(node) && isMergeKeyPredicate(node)) {
      return true;
    }
    if (isGroup(node) && hasMergeKeyInGroup(node)) {
      return true;
    }
  }
  return false;
}

function hasMergeKeyInGroup(group: FilterGroup): boolean {
  for (const child of group.conditions) {
    if (child.kind === "predicate" && isMergeKeyPredicate(child)) {
      return true;
    }
    if (child.kind === "group" && hasMergeKeyInGroup(child)) {
      return true;
    }
  }
  return false;
}

function flattenImplicitAnd(
  conditions: JoinConditionNode[],
): FilterPredicate[] | null {
  const flat: FilterPredicate[] = [];

  for (const node of conditions) {
    if (isPredicate(node)) {
      flat.push(node);
      continue;
    }

    if (
      isGroup(node) &&
      node.logic === "AND" &&
      node.conditions.every((child) => child.kind === "predicate")
    ) {
      flat.push(...(node.conditions as FilterPredicate[]));
      continue;
    }

    return null;
  }

  return flat;
}

export function extractKeyPairs(
  conditions: JoinConditionNode[],
): JoinKeyPair[] | null {
  const flat = flattenImplicitAnd(conditions);
  if (!flat || flat.length === 0) {
    return null;
  }

  const pairs: JoinKeyPair[] = [];
  for (const node of flat) {
    if (!isMergeKeyPredicate(node)) {
      return null;
    }
    pairs.push({ id: node.id, left: node.left, right: node.right });
  }

  return pairs;
}

export function keyPairsToConditions(
  pairs: JoinKeyPair[],
): JoinConditionNode[] {
  return pairs.map((pair) => {
    const predicate = createFilterPredicate();
    predicate.id = pair.id;
    predicate.left = pair.left;
    predicate.right = pair.right;
    predicate.rightType = "column";
    predicate.operator = "==";
    return predicate;
  });
}

export function detectJoinOnMode(conditions: JoinConditionNode[]): JoinOnMode {
  if (conditions.length === 0) {
    return "match_columns";
  }
  // Legacy null/zero OR trees (step 45) edit as Compound; new CASE keys use Pre-join keys.
  if (extractKeyPairs(conditions)) {
    return "match_columns";
  }
  return "compound";
}

function formatOperator(operator: string): string {
  if (operator === "IS_NULL") {
    return "IS NULL";
  }
  if (operator === "IS_NOT_NULL") {
    return "IS NOT NULL";
  }
  return operator;
}

function summarizePredicate(predicate: FilterPredicate): string {
  if (NULL_FILTER_OPERATORS.has(predicate.operator as FilterOperator)) {
    return `${predicate.left} ${formatOperator(predicate.operator)}`;
  }

  const right =
    predicate.rightType === "column"
      ? predicate.right
      : `'${predicate.right}'`;

  return `${predicate.left} ${predicate.operator} ${right}`;
}

function summarizeNode(node: JoinConditionNode): string {
  if (isPredicate(node)) {
    return summarizePredicate(node);
  }

  const parts = node.conditions
    .filter((child): child is JoinConditionNode => child.kind !== "expression")
    .map((child) => summarizeNode(child))
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return "—";
  }
  if (parts.length === 1) {
    return parts[0]!;
  }

  const joiner = ` ${node.logic} `;
  return `(${parts.join(joiner)})`;
}

export function summarizeNullZeroDefault(config: NullZeroDefaultKey): string {
  const zeroPart = config.treatZeroAsMissing ? " or 0" : "";
  return `When ${config.upstreamColumn} is null${zeroPart}, match ${config.joinedColumn} = ${config.defaultLiteral}; else ${config.upstreamColumn} = ${config.joinedColumn}`;
}

export function summarizeJoinConditions(
  conditions: JoinConditionNode[],
): string {
  if (conditions.length === 0) {
    return "No ON conditions";
  }

  const nullZero = parseNullZeroDefault(conditions);
  if (nullZero) {
    return summarizeNullZeroDefault(nullZero);
  }

  if (conditions.length === 1) {
    return summarizeNode(conditions[0]!);
  }

  return conditions.map((node) => summarizeNode(node)).join(" AND ");
}

export function buildNullZeroDefaultConditions(
  config: NullZeroDefaultKey,
): JoinConditionNode[] {
  const nullOrZero = createFilterGroup("OR");
  const nullPredicate = createFilterPredicate();
  nullPredicate.left = config.upstreamColumn;
  nullPredicate.operator = "IS_NULL";
  nullPredicate.right = "";
  nullPredicate.rightType = "literal";
  nullOrZero.conditions.push(nullPredicate);

  if (config.treatZeroAsMissing) {
    const zeroPredicate = createFilterPredicate();
    zeroPredicate.left = config.upstreamColumn;
    zeroPredicate.operator = "==";
    zeroPredicate.right = "0";
    zeroPredicate.rightType = "literal";
    nullOrZero.conditions.push(zeroPredicate);
  }

  const defaultPredicate = createFilterPredicate();
  defaultPredicate.left = config.joinedColumn;
  defaultPredicate.operator = "==";
  defaultPredicate.right = config.defaultLiteral;
  defaultPredicate.rightType = "literal";

  const missingBranch = createFilterGroup("AND");
  missingBranch.conditions.push(nullOrZero, defaultPredicate);

  const mergePredicate = createFilterPredicate();
  mergePredicate.left = config.upstreamColumn;
  mergePredicate.operator = "==";
  mergePredicate.right = config.joinedColumn;
  mergePredicate.rightType = "column";

  const outerOr = createFilterGroup("OR");
  outerOr.conditions.push(missingBranch, mergePredicate);

  return [outerOr];
}

function isLiteralEquality(
  predicate: FilterPredicate,
  column: string,
  literal: string,
): boolean {
  return (
    predicate.left === column &&
    predicate.operator === "==" &&
    predicate.rightType === "literal" &&
    predicate.right === literal
  );
}

function isNullPredicate(predicate: FilterPredicate, column: string): boolean {
  return predicate.left === column && predicate.operator === "IS_NULL";
}

function isZeroPredicate(predicate: FilterPredicate, column: string): boolean {
  return isLiteralEquality(predicate, column, "0");
}

export function parseNullZeroDefault(
  conditions: JoinConditionNode[],
): NullZeroDefaultKey | null {
  if (conditions.length !== 1 || !isGroup(conditions[0]!)) {
    return null;
  }

  const root = conditions[0]!;
  if (root.logic !== "OR" || root.conditions.length !== 2) {
    return null;
  }

  const [first, second] = root.conditions;
  if (
    !first ||
    !second ||
    first.kind !== "group" ||
    first.logic !== "AND" ||
    first.conditions.length !== 2
  ) {
    return null;
  }
  if (second.kind !== "predicate" || !isMergeKeyPredicate(second)) {
    return null;
  }

  const upstreamColumn = second.left;
  const joinedColumn = second.right;

  const [guardGroup, defaultPredicate] = first.conditions;
  if (!guardGroup || guardGroup.kind !== "group" || guardGroup.logic !== "OR") {
    return null;
  }
  if (!defaultPredicate || defaultPredicate.kind !== "predicate") {
    return null;
  }
  if (
    defaultPredicate.left !== joinedColumn ||
    defaultPredicate.rightType !== "literal" ||
    defaultPredicate.operator !== "=="
  ) {
    return null;
  }

  const guards = guardGroup.conditions.filter(
    (child): child is FilterPredicate => child.kind === "predicate",
  );
  const hasNull = guards.some((guard) => isNullPredicate(guard, upstreamColumn));
  const hasZero = guards.some((guard) => isZeroPredicate(guard, upstreamColumn));

  if (!hasNull) {
    return null;
  }

  const onlyNull = guards.length === 1 && hasNull;
  const nullAndZero =
    guards.length === 2 && hasNull && hasZero && guards.every(
      (guard) =>
        isNullPredicate(guard, upstreamColumn) ||
        isZeroPredicate(guard, upstreamColumn),
    );

  if (!onlyNull && !nullAndZero) {
    return null;
  }

  return {
    upstreamColumn,
    joinedColumn,
    defaultLiteral: defaultPredicate.right,
    treatZeroAsMissing: hasZero,
  };
}

export function createDefaultNullZeroKey(
  leftColumnOptions: { value: string }[],
  rightColumnOptions: { value: string }[],
): NullZeroDefaultKey {
  return {
    upstreamColumn: leftColumnOptions[0]?.value ?? "",
    joinedColumn: rightColumnOptions[0]?.value ?? "",
    defaultLiteral: "1",
    treatZeroAsMissing: true,
  };
}

export function buildRecipeConditions(
  recipeId: JoinOnRecipeId,
  leftColumns: string[],
  rightColumns: string[],
): JoinConditionNode[] | "open_pre_join_keys" {
  const left = (index: number) => leftColumns[index] ?? "";
  const right = (index: number) => rightColumns[index] ?? "";

  switch (recipeId) {
    case "single_key":
      return keyPairsToConditions([createJoinKeyPair(left(0), right(0))]);
    case "two_key_and":
      return keyPairsToConditions([
        createJoinKeyPair(left(0), right(0)),
        createJoinKeyPair(left(1), right(1)),
      ]);
    case "alternate_or": {
      const first = createFilterPredicate();
      first.left = left(0);
      first.right = right(0);
      first.rightType = "column";
      const second = createFilterPredicate();
      second.left = left(1);
      second.right = right(1);
      second.rightType = "column";
      const orGroup = createFilterGroup("OR");
      orGroup.conditions.push(first, second);
      return [orGroup];
    }
    case "null_zero_default":
      return "open_pre_join_keys";
    default:
      return keyPairsToConditions([createJoinKeyPair()]);
  }
}

export const MERGE_KEY_REQUIRED_MESSAGE =
  "Join ON needs at least one column-to-column equality key (upstream.col == joined.col).";

export const PRE_JOIN_KEYS_CASE_GUIDANCE =
  "For CASE-like keys (null/zero → default), create a Pre-join key, then Match columns on the computed output (e.g. c.effective_venture_id == v.id).";
