import { describe, expect, it } from "vitest";

import {
  adaptDerivation,
  normalizeExpressionWhitespace,
} from "@/lib/adapter/derivations";
import { createBlueprintDerivation } from "@/types/derivations";

describe("normalizeExpressionWhitespace", () => {
  it("turns newlines and extra spaces into single spaces", () => {
    expect(
      normalizeExpressionWhitespace(
        "CASE WHEN tbl.venture_id IS NULL OR tbl.venture_id = 0\nTHEN 1 else tbl.venture_id",
      ),
    ).toBe(
      "CASE WHEN tbl.venture_id IS NULL OR tbl.venture_id = 0 THEN 1 else tbl.venture_id",
    );
  });
});

describe("adaptDerivation expression whitespace", () => {
  it("exports multi-line advanced CASE as a single-line expression", () => {
    const derivation = createBlueprintDerivation();
    derivation.variableName = "derived_venture_id";
    derivation.mode = "advanced";
    derivation.advancedExpression =
      "CASE WHEN tbl.venture_id IS NULL OR tbl.venture_id = 0\nTHEN 1 else tbl.venture_id";

    expect(adaptDerivation(derivation)).toEqual({
      variable_name: "derived_venture_id",
      transform_type: "EXPRESSION",
      expression:
        "CASE WHEN tbl.venture_id IS NULL OR tbl.venture_id = 0 THEN 1 else tbl.venture_id",
    });
  });
});
