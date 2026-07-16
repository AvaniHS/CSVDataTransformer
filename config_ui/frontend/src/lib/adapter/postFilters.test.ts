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
    expression.value = "department_name == 'AI Engg'";

    expect(adaptPostFilterNodes([expression])).toEqual([
      { type: "expression", value: "department_name == 'AI Engg'" },
    ]);
  });

  it("converts predicates to unqualified expression form", () => {
    const predicate = createFilterPredicate();
    predicate.left = "department_name";
    predicate.operator = "==";
    predicate.rightType = "literal";
    predicate.right = "AI Engg";

    expect(adaptPostFilterNodes([predicate])).toEqual([
      { type: "expression", value: "department_name == 'AI Engg'" },
    ]);
  });

  it("converts null checks and groups", () => {
    const notNull = createFilterPredicate();
    notNull.left = "employee_id";
    notNull.operator = "IS_NOT_NULL";

    const cmp = createFilterPredicate();
    cmp.left = "line_amount";
    cmp.operator = ">";
    cmp.rightType = "literal";
    cmp.right = "0";

    const group = createFilterGroup("AND");
    group.conditions = [notNull, cmp];

    expect(adaptPostFilterNodes([group])).toEqual([
      {
        type: "expression",
        value: "(employee_id.notna()) and (line_amount > 0)",
      },
    ]);
  });

  it("does not emit alias.column or physical alias__column from predicates", () => {
    const predicate = createFilterPredicate();
    predicate.left = "status";
    predicate.operator = "==";
    predicate.rightType = "literal";
    predicate.right = "ACTIVE";

    const adapted = adaptPostFilterNodes([predicate]);
    const value = String(adapted[0]?.value ?? "");
    expect(value).not.toMatch(/\./);
    expect(value).not.toContain("__");
    expect(adapted[0]).toEqual({
      type: "expression",
      value: "status == 'ACTIVE'",
    });
  });
});
