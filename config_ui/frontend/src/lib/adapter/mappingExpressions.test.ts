import { describe, expect, it } from "vitest";

import { isQuotedStringLiteral } from "@/lib/adapter/mappingExpressions";

describe("isQuotedStringLiteral", () => {
  it("accepts single quoted constants from samples", () => {
    expect(isQuotedStringLiteral("'MANUAL_TEST'")).toBe(true);
    expect(isQuotedStringLiteral("'CSV_TRANSFORMER'")).toBe(true);
    expect(isQuotedStringLiteral('"USA"')).toBe(true);
  });

  it("rejects formula expressions", () => {
    expect(isQuotedStringLiteral("ord.qty.where(ord.qty < 0)")).toBe(false);
    expect(isQuotedStringLiteral("gam.country_code.fillna('USA')")).toBe(
      false,
    );
    expect(isQuotedStringLiteral('"a" + "b"')).toBe(false);
  });

  it("handles escaped quotes inside a single literal", () => {
    expect(isQuotedStringLiteral("'it\\'s'")).toBe(true);
  });
});
