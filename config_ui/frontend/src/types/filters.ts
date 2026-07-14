/** Filter AST — aligns with engine FilterItem (§5.3.3). */

export type LogicType = "AND" | "OR";

export type RightType = "literal" | "column";

export type FilterPredicate = {
  id: string;
  kind: "predicate";
  left: string;
  operator: string;
  right: string;
  rightType: RightType;
};

export type FilterExpression = {
  id: string;
  kind: "expression";
  value: string;
};

export type FilterGroup = {
  id: string;
  kind: "group";
  logic: LogicType;
  conditions: FilterNode[];
};

export type FilterNode = FilterPredicate | FilterExpression | FilterGroup;

export const FILTER_OPERATORS = [
  "==",
  "!=",
  "<",
  "<=",
  ">",
  ">=",
  "IN",
  "NOT_IN",
  "LIKE",
  "NOT_LIKE",
  "IS_NULL",
  "IS_NOT_NULL",
] as const;

export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export const NULL_FILTER_OPERATORS = new Set<FilterOperator>([
  "IS_NULL",
  "IS_NOT_NULL",
]);

export function createFilterPredicate(): FilterPredicate {
  return {
    id: crypto.randomUUID(),
    kind: "predicate",
    left: "",
    operator: "==",
    right: "",
    rightType: "literal",
  };
}

export function createFilterGroup(logic: LogicType = "AND"): FilterGroup {
  return {
    id: crypto.randomUUID(),
    kind: "group",
    logic,
    conditions: [],
  };
}

export function createFilterExpression(): FilterExpression {
  return {
    id: crypto.randomUUID(),
    kind: "expression",
    value: "",
  };
}

export function cloneFilterNodes(nodes: FilterNode[]): FilterNode[] {
  return nodes.map((node) => {
    if (node.kind === "group") {
      return {
        ...node,
        id: crypto.randomUUID(),
        conditions: cloneFilterNodes(node.conditions),
      };
    }
    return { ...node, id: crypto.randomUUID() };
  });
}
