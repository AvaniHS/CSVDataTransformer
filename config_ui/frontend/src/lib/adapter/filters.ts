import { parseLiteral, parseLiteralList } from "@/lib/adapter/cast";
import {
  assertEngineFilterDialect,
  type FilterDialectScope,
} from "@/lib/adapter/filterDialect";
import type { FilterNode } from "@/types/filters";
import { NULL_FILTER_OPERATORS } from "@/types/filters";

export type EngineFilterItem = Record<string, unknown>;

/**
 * Adapt wizard filter nodes to engine filter items and freeze the sample
 * dialect for the given scope (step **59**).
 */
export function adaptFilterNodes(
  nodes: FilterNode[],
  scope: FilterDialectScope = "pre",
): EngineFilterItem[] {
  const adapted = nodes.map((node) => adaptFilterNode(node));
  assertEngineFilterDialect(adapted, {
    scope,
    fieldPrefix: scope === "post" ? "post_filters" : "filters",
  });
  return adapted;
}

function adaptFilterNode(node: FilterNode): EngineFilterItem {
  if (node.kind === "expression") {
    return {
      type: "expression",
      value: node.value,
    };
  }

  if (node.kind === "group") {
    return {
      logic: node.logic,
      conditions: node.conditions.map((child) => adaptFilterNode(child)),
    };
  }

  const isNullOp = (NULL_FILTER_OPERATORS as ReadonlySet<string>).has(
    node.operator,
  );
  if (isNullOp) {
    return {
      left: node.left,
      operator: node.operator,
    };
  }

  let right: unknown = node.right;
  if (node.rightType === "literal") {
    if (node.operator === "IN" || node.operator === "NOT_IN") {
      right = parseLiteralList(node.right);
    } else if (typeof node.right === "string") {
      right = parseLiteral(node.right);
    }
  }

  return {
    left: node.left,
    operator: node.operator,
    right,
    right_type: node.rightType,
  };
}
