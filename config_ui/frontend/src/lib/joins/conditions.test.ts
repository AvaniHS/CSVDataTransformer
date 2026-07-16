import { describe, expect, it } from "vitest";

import {
  buildNullZeroDefaultConditions,
  buildRecipeConditions,
  detectJoinOnMode,
  extractKeyPairs,
  hasMergeKey,
  keyPairsToConditions,
  parseNullZeroDefault,
  summarizeJoinConditions,
} from "@/lib/joins/conditions";
import { createFilterPredicate } from "@/types/filters";

describe("join conditions", () => {
  it("detects merge keys in nested groups", () => {
    const merge = createFilterPredicate();
    merge.left = "c.venture_id";
    merge.right = "v.id";
    merge.rightType = "column";

    const orGroup = buildRecipeConditions(
      "alternate_or",
      ["emp.sku", "emp.legacy_sku"],
      ["prod.sku", "prod.sku"],
    );

    expect(hasMergeKey(orGroup as ReturnType<typeof keyPairsToConditions>)).toBe(
      true,
    );
  });

  it("extracts and rebuilds key pairs", () => {
    const conditions = keyPairsToConditions([
      { id: "a", left: "emp.department_id", right: "dept.id" },
      { id: "b", left: "emp.region", right: "dept.region" },
    ]);

    expect(extractKeyPairs(conditions)).toEqual([
      { id: "a", left: "emp.department_id", right: "dept.id" },
      { id: "b", left: "emp.region", right: "dept.region" },
    ]);
    expect(detectJoinOnMode(conditions)).toBe("match_columns");
  });

  it("builds null/zero default OR group and parses it back", () => {
    const config = {
      upstreamColumn: "c.venture_id",
      joinedColumn: "v.id",
      defaultLiteral: "1",
      treatZeroAsMissing: true,
    };

    const conditions = buildNullZeroDefaultConditions(config);
    expect(parseNullZeroDefault(conditions)).toEqual(config);
    expect(hasMergeKey(conditions)).toBe(true);
    expect(summarizeJoinConditions(conditions)).toContain("c.venture_id");
    expect(detectJoinOnMode(conditions)).toBe("compound");
  });

  it("builds alternate OR recipe", () => {
    const tree = buildRecipeConditions(
      "alternate_or",
      ["emp.sku", "emp.legacy_sku"],
      ["prod.sku", "prod.sku"],
    );
    expect(tree).not.toBe("open_pre_join_keys");
    if (tree === "open_pre_join_keys") {
      return;
    }
    expect(summarizeJoinConditions(tree)).toContain("OR");
  });

  it("routes null/zero recipe to Pre-join keys", () => {
    expect(
      buildRecipeConditions("null_zero_default", ["c.venture_id"], ["v.id"]),
    ).toBe("open_pre_join_keys");
  });

  it("flags missing merge keys", () => {
    const literalOnly = createFilterPredicate();
    literalOnly.left = "v.id";
    literalOnly.right = "1";
    literalOnly.rightType = "literal";

    expect(hasMergeKey([literalOnly])).toBe(false);
  });
});
