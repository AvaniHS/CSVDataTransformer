import { describe, expect, it } from "vitest";

import { adaptPostFilterNodes } from "@/lib/adapter/postFilters";
import {
  createFilterExpression,
  createFilterGroup,
  createFilterPredicate,
} from "@/types/filters";

describe("adaptPostFilterNodes", () => {
  it("keeps expression nodes in sample shape", () => {
    const expression = createFilterExpression();
    expression.value = "line_score >= 10";

    expect(adaptPostFilterNodes([expression])).toEqual([
      { type: "expression", value: "line_score >= 10" },
    ]);
  });

  it("preserves predicates with unqualified target columns", () => {
    const predicate = createFilterPredicate();
    predicate.left = "department_name";
    predicate.operator = "==";
    predicate.rightType = "literal";
    predicate.right = "AI Engg";

    expect(adaptPostFilterNodes([predicate])).toEqual([
      {
        left: "department_name",
        operator: "==",
        right: "AI Engg",
        right_type: "literal",
      },
    ]);
  });

  it("preserves nested group + expression dual form", () => {
    const engineering = createFilterPredicate();
    engineering.left = "dept_kind";
    engineering.operator = "==";
    engineering.rightType = "literal";
    engineering.right = "engineering";

    const nonSales = createFilterPredicate();
    nonSales.left = "dept_kind";
    nonSales.operator = "==";
    nonSales.rightType = "literal";
    nonSales.right = "non_sales";

    const group = createFilterGroup("OR");
    group.conditions = [engineering, nonSales];

    const expression = createFilterExpression();
    expression.value = "line_score >= 10";

    expect(adaptPostFilterNodes([group, expression])).toEqual([
      {
        logic: "OR",
        conditions: [
          {
            left: "dept_kind",
            operator: "==",
            right: "engineering",
            right_type: "literal",
          },
          {
            left: "dept_kind",
            operator: "==",
            right: "non_sales",
            right_type: "literal",
          },
        ],
      },
      { type: "expression", value: "line_score >= 10" },
    ]);
  });

  it("does not invent alias.column or alias__column in predicate export", () => {
    const predicate = createFilterPredicate();
    predicate.left = "status";
    predicate.operator = "==";
    predicate.rightType = "literal";
    predicate.right = "ACTIVE";

    const adapted = adaptPostFilterNodes([predicate]);
    expect(JSON.stringify(adapted)).not.toMatch(/\./);
    expect(JSON.stringify(adapted)).not.toContain("__");
    expect(adapted[0]).toEqual({
      left: "status",
      operator: "==",
      right: "ACTIVE",
      right_type: "literal",
    });
  });
});
