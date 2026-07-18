import { parseLiteralList } from "@/lib/adapter/cast";
import type { FilterNode } from "@/types/filters";
import { NULL_FILTER_OPERATORS } from "@/types/filters";

export type EngineFilterItem = Record<string, unknown>;

export function adaptFilterNodes(nodes: FilterNode[]): EngineFilterItem[] {
  return nodes.map((node) => adaptFilterNode(node));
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
      conditions: adaptFilterNodes(node.conditions),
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

  const right =
    node.rightType === "literal" &&
    (node.operator === "IN" || node.operator === "NOT_IN")
      ? parseLiteralList(node.right)
      : node.right;

  return {
    left: node.left,
    operator: node.operator,
    right,
    right_type: node.rightType,
  };
}
