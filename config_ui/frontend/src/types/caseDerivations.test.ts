import { describe, expect, it } from "vitest";

import {
  formatNativeCaseText,
  nullZeroDefaultCase,
  summarizeNativeCase,
} from "@/types/caseDerivations";

describe("native CASE summaries", () => {
  it("formats CASE as a single line with spaces (no newlines)", () => {
    const spec = nullZeroDefaultCase("ord.product_sku", "UNKNOWN");
    const text = formatNativeCaseText(spec);
    expect(text).not.toContain("\n");
    expect(text).toContain("CASE WHEN");
    expect(text).toContain("THEN UNKNOWN");
    expect(text).toContain("ELSE ord.product_sku END");
    expect(summarizeNativeCase(spec)).toBe(text);
  });
});
