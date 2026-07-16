import { describe, expect, it } from "vitest";

import { insertTokenAtCaret } from "@/lib/filters/insertToken";

describe("insertTokenAtCaret", () => {
  it("inserts at the end when caret is at the end", () => {
    expect(insertTokenAtCaret("", "emp.id", 0)).toEqual({
      value: "emp.id",
      caret: 6,
    });
  });

  it("adds spacing around an inserted mid-string token", () => {
    expect(insertTokenAtCaret("x ==", "emp.status", 4)).toEqual({
      value: "x == emp.status",
      caret: 15,
    });
  });

  it("replaces the selected range", () => {
    expect(insertTokenAtCaret("emp.old == 1", "emp.new", 0, 7)).toEqual({
      value: "emp.new == 1",
      caret: 7,
    });
  });
});
