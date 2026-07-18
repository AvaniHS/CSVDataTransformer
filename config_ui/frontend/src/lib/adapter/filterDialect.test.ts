import { describe, expect, it } from "vitest";

import {
  assertSampleFilterReference,
  containsPhysicalColumnRef,
  containsQualifiedColumnRef,
  dialectSafeTokenValues,
} from "@/lib/adapter/filterDialect";
import { adaptFilterNodes } from "@/lib/adapter/filters";
import { adaptPostFilterNodes } from "@/lib/adapter/postFilters";
import {
  qualifiedColumnOptions,
  targetColumnOptions,
} from "@/lib/filters/options";
import { insertTokenAtCaret } from "@/lib/filters/insertToken";
import {
  createFilterExpression,
  createFilterPredicate,
} from "@/types/filters";

describe("filter dialect freeze (step 59)", () => {
  it("detects physical alias__column refs", () => {
    expect(containsPhysicalColumnRef("emp__id")).toBe(true);
    expect(containsPhysicalColumnRef("emp.id == 1")).toBe(false);
    expect(containsQualifiedColumnRef("emp.department_id >= 0")).toBe(true);
    expect(containsQualifiedColumnRef("line_score >= 10")).toBe(false);
  });

  it("keeps pre-filter expression tokens in alias.column form", () => {
    const inserted = insertTokenAtCaret("", "emp.department_id", 0);
    expect(inserted.value).toBe("emp.department_id");
    expect(containsPhysicalColumnRef(inserted.value)).toBe(false);

    const expression = createFilterExpression();
    expression.value = `${inserted.value} >= 0`;
    expect(adaptFilterNodes([expression], "pre")).toEqual([
      { type: "expression", value: "emp.department_id >= 0" },
    ]);
  });

  it("keeps post-filter expression tokens as bare target names", () => {
    const inserted = insertTokenAtCaret("", "line_score", 0);
    const expression = createFilterExpression();
    expression.value = `${inserted.value} >= 10`;
    expect(adaptPostFilterNodes([expression])).toEqual([
      { type: "expression", value: "line_score >= 10" },
    ]);
  });

  it("rejects physical refs and qualified post-filter refs on export", () => {
    const physical = createFilterPredicate();
    physical.left = "emp__department_id";
    physical.operator = "IS_NOT_NULL";
    expect(() => adaptFilterNodes([physical], "pre")).toThrow(/alias__column/);

    const qualifiedPost = createFilterPredicate();
    qualifiedPost.left = "dept.name";
    qualifiedPost.operator = "==";
    qualifiedPost.rightType = "literal";
    qualifiedPost.right = "Engineering";
    expect(() => adaptPostFilterNodes([qualifiedPost])).toThrow(
      /bare target column/,
    );
  });

  it("token option builders never emit physical or post-qualified names", () => {
    expect(
      qualifiedColumnOptions("emp", [
        { name: "id", inferredType: "string" },
        { name: "bad__name", inferredType: "string" },
      ]).map((option) => option.value),
    ).toEqual(["emp.id"]);

    expect(
      targetColumnOptions(["line_score", "dept.name", "emp__id", ""]),
    ).toEqual([
      { value: "line_score", label: "line_score", keywords: "line_score" },
    ]);

    expect(dialectSafeTokenValues(["emp.id", "emp__id"], "pre")).toEqual([
      "emp.id",
    ]);
  });

  it("assertSampleFilterReference allows sample-shaped refs", () => {
    expect(() =>
      assertSampleFilterReference("emp.department_id", {
        scope: "pre",
        field: "pre_filters[0].left",
      }),
    ).not.toThrow();
    expect(() =>
      assertSampleFilterReference("line_score", {
        scope: "post",
        field: "post_filters[0].left",
      }),
    ).not.toThrow();
  });
});
