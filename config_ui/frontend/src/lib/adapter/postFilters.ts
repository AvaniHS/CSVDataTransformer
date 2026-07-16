import { parseLiteralList } from "@/lib/adapter/cast";
import type { FilterNode } from "@/types/filters";
import { NULL_FILTER_OPERATORS } from "@/types/filters";
import type { EngineFilterItem } from "@/lib/adapter/filters";

/**
 * Sample-compatible post_filters (§5.3.6 / step 42): emit expression form with
 * unqualified target column names — e.g. `{ type: "expression", value: "line_amount > 0" }`.
 * Wizard may keep predicates; export adapts them here.
 */
export function adaptPostFilterNodes(nodes: FilterNode[]): EngineFilterItem[] {
  return nodes
    .map((node) => adaptPostFilterNode(node))
    .filter((item): item is EngineFilterItem => item !== null);
}

function adaptPostFilterNode(node: FilterNode): EngineFilterItem | null {
  const value = filterNodeToExpression(node)?.trim();
  if (!value) {
    return null;
  }
  return { type: "expression", value };
}

export function filterNodeToExpression(node: FilterNode): string | null {
  if (node.kind === "expression") {
    const value = node.value.trim();
    return value.length > 0 ? value : null;
  }

  if (node.kind === "group") {
    const parts = node.conditions
      .map((child) => filterNodeToExpression(child))
      .filter((part): part is string => Boolean(part));
    if (parts.length === 0) {
      return null;
    }
    if (parts.length === 1) {
      return parts[0];
    }
    const joiner = node.logic === "OR" ? " or " : " and ";
    return parts.map((part) => `(${part})`).join(joiner);
  }

  return predicateToExpression(node);
}

function predicateToExpression(node: {
  left: string;
  operator: string;
  right: string;
  rightType: string;
}): string | null {
  const left = node.left.trim();
  if (!left) {
    return null;
  }

  const operator = node.operator;
  if ((NULL_FILTER_OPERATORS as ReadonlySet<string>).has(operator)) {
    return operator === "IS_NULL" ? `${left}.isna()` : `${left}.notna()`;
  }

  const rightRaw = node.right.trim();
  if (!rightRaw && operator !== "IN" && operator !== "NOT_IN") {
    return null;
  }

  if (operator === "IN" || operator === "NOT_IN") {
    const items =
      node.rightType === "literal"
        ? parseLiteralList(rightRaw).map((item) => formatLiteral(item))
        : [rightRaw];
    if (items.length === 0) {
      return null;
    }
    const list = `[${items.join(", ")}]`;
    return operator === "IN" ? `${left} in ${list}` : `${left} not in ${list}`;
  }

  if (operator === "LIKE") {
    const pattern =
      node.rightType === "literal" ? formatLiteral(rightRaw) : rightRaw;
    return `${left}.str.contains(${pattern}, regex=True, na=False)`;
  }

  if (operator === "NOT_LIKE") {
    const pattern =
      node.rightType === "literal" ? formatLiteral(rightRaw) : rightRaw;
    return `~${left}.str.contains(${pattern}, regex=True, na=False)`;
  }

  const right =
    node.rightType === "column" ? rightRaw : formatLiteral(rightRaw);
  return `${left} ${operator} ${right}`;
}

function formatLiteral(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "''";
  }
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed;
  }
  if (/^(true|false)$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return trimmed;
  }
  const escaped = trimmed.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  return `'${escaped}'`;
}
