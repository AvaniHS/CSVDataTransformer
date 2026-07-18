/** Native engine CASE shape for derivations / pre-join keys (step 61). */

import {
  cloneFilterNodes,
  createFilterGroup,
  createFilterPredicate,
  NULL_FILTER_OPERATORS,
  type FilterGroup,
  type FilterNode,
  type FilterPredicate,
} from "@/types/filters";
import type { JoinConditionNode } from "@/types/joins";

export type CaseScalar = string | number | boolean;

export type CaseBranchUi = {
  id: string;
  when: JoinConditionNode;
  then: CaseScalar;
};

export type NativeCaseSpec = {
  branches: CaseBranchUi[];
  /** Engine `else` — column ref or literal. */
  elseValue: CaseScalar;
};

export function hasNativeCase(
  value: { nativeCase?: NativeCaseSpec | null } | null | undefined,
): boolean {
  return Boolean(value?.nativeCase?.branches?.length);
}

export function cloneNativeCase(
  spec: NativeCaseSpec | null | undefined,
): NativeCaseSpec | null {
  if (!spec?.branches.length) {
    return null;
  }
  return {
    elseValue: spec.elseValue,
    branches: spec.branches.map((branch) => ({
      id: crypto.randomUUID(),
      then: branch.then,
      when: cloneFilterNodes([branch.when])[0] as JoinConditionNode,
    })),
  };
}

export function parseCaseScalar(raw: string): CaseScalar {
  const trimmed = raw.trim();
  if (trimmed === "true") {
    return true;
  }
  if (trimmed === "false") {
    return false;
  }
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }
  return trimmed;
}

function formatCaseScalar(value: CaseScalar): string {
  if (typeof value === "string") {
    return value;
  }
  return String(value);
}

function formatFilterNode(node: FilterNode | JoinConditionNode): string {
  if (node.kind === "expression") {
    return node.value.trim() || "…";
  }
  if (node.kind === "group") {
    const parts = node.conditions.map((child) => formatFilterNode(child));
    if (parts.length === 0) {
      return "()";
    }
    if (parts.length === 1) {
      return parts[0];
    }
    return `(${parts.join(` ${node.logic} `)})`;
  }

  const predicate = node as FilterPredicate;
  const left = predicate.left.trim() || "?";
  if ((NULL_FILTER_OPERATORS as ReadonlySet<string>).has(predicate.operator)) {
    return `${left} ${predicate.operator}`;
  }
  const right =
    predicate.rightType === "literal"
      ? JSON.stringify(predicate.right)
      : predicate.right.trim() || "?";
  return `${left} ${predicate.operator} ${right}`;
}

/** Single-line human-readable CASE (spaces only — never embed \\n). */
export function formatNativeCaseText(spec: NativeCaseSpec): string {
  const parts: string[] = ["CASE"];
  for (const branch of spec.branches) {
    parts.push(`WHEN ${formatFilterNode(branch.when)}`);
    parts.push(`THEN ${formatCaseScalar(branch.then)}`);
  }
  parts.push(`ELSE ${formatCaseScalar(spec.elseValue)}`);
  parts.push("END");
  return parts.join(" ");
}

/** @deprecated Prefer formatNativeCaseText — kept for call sites expecting an array. */
export function formatNativeCaseLines(spec: NativeCaseSpec): string[] {
  return [formatNativeCaseText(spec)];
}

/** One-line summary for list rows / compact banners. */
export function summarizeNativeCase(spec: NativeCaseSpec): string {
  return formatNativeCaseText(spec);
}

/** Null/zero → default as engine-native CASE (step 61). */
export function nullZeroDefaultCase(
  column: string,
  defaultLiteral = "1",
): NativeCaseSpec {
  const col = column.trim() || "alias.column";
  const isNull = createFilterPredicate();
  isNull.left = col;
  isNull.operator = "IS_NULL";

  const isZero = createFilterPredicate();
  isZero.left = col;
  isZero.operator = "==";
  isZero.rightType = "literal";
  isZero.right = "0";

  const when = createFilterGroup("OR");
  when.conditions = [isNull, isZero];

  return {
    branches: [
      {
        id: crypto.randomUUID(),
        when,
        then: parseCaseScalar(defaultLiteral),
      },
    ],
    elseValue: col,
  };
}

export function isJoinConditionNode(
  node: FilterPredicate | FilterGroup | { kind: string },
): node is JoinConditionNode {
  return node.kind === "predicate" || node.kind === "group";
}
