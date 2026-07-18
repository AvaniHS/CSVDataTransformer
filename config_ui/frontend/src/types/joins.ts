/** Blueprint join models — maps to engine `sources.joins[]` (§5.3.4). */

import {
  cloneFilterNodes,
  type FilterGroup,
  type FilterNode,
  type FilterPredicate,
} from "@/types/filters";

export type JoinType = "LEFT" | "INNER" | "RIGHT" | "OUTER";

export type JoinConditionNode = FilterPredicate | FilterGroup;

export type BlueprintJoin = {
  id: string;
  joinType: JoinType;
  /** Session upload id → `joins[].file_name`. */
  sourceFileId: string;
  alias: string;
  conditions: JoinConditionNode[];
  /** Per-join pre-filters — maps to `joins[].pre_filters`. */
  preFilters: FilterNode[];
};

export const JOIN_TYPE_OPTIONS = [
  { value: "INNER", label: "INNER" },
  { value: "LEFT", label: "LEFT" },
  { value: "RIGHT", label: "RIGHT" },
  { value: "OUTER", label: "OUTER" },
] as const;

export function createBlueprintJoin(): BlueprintJoin {
  return {
    id: crypto.randomUUID(),
    joinType: "LEFT",
    sourceFileId: "",
    alias: "",
    conditions: [],
    preFilters: [],
  };
}

export function cloneJoins(joins: BlueprintJoin[]): BlueprintJoin[] {
  return joins.map((join) => ({
    ...join,
    id: crypto.randomUUID(),
    conditions: cloneFilterNodes(join.conditions) as JoinConditionNode[],
    preFilters: cloneFilterNodes(join.preFilters),
  }));
}

export function isJoinConditionNode(node: FilterNode): node is JoinConditionNode {
  return node.kind === "predicate" || node.kind === "group";
}

export function asJoinConditions(nodes: FilterNode[]): JoinConditionNode[] {
  return nodes.filter(isJoinConditionNode) as JoinConditionNode[];
}
