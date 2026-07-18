import { describe, expect, it, beforeEach } from "vitest";

import {
  BLUEPRINT_SIDEBAR_WIDTH,
  clampWidth,
  clearStoredWidth,
  readStoredWidth,
  writeStoredWidth,
} from "@/lib/layout/resizableWidth";

describe("clampWidth", () => {
  it("clamps below min and above max", () => {
    expect(clampWidth(100, 180, 480)).toBe(180);
    expect(clampWidth(600, 180, 480)).toBe(480);
  });

  it("rounds to whole pixels", () => {
    expect(clampWidth(200.6, 180, 480)).toBe(201);
  });

  it("falls back to min for non-finite values", () => {
    expect(clampWidth(Number.NaN, 180, 480)).toBe(180);
    expect(clampWidth(Number.POSITIVE_INFINITY, 180, 480)).toBe(180);
  });
});

describe("sessionStorage width helpers", () => {
  const key = BLUEPRINT_SIDEBAR_WIDTH.storageKey;

  beforeEach(() => {
    sessionStorage.clear();
  });

  it("reads the fallback when nothing is stored", () => {
    expect(readStoredWidth(key, 256, 180, 480)).toBe(256);
  });

  it("round-trips a stored width and clamps on read", () => {
    writeStoredWidth(key, 320);
    expect(readStoredWidth(key, 256, 180, 480)).toBe(320);

    writeStoredWidth(key, 999);
    expect(readStoredWidth(key, 256, 180, 480)).toBe(480);
  });

  it("ignores invalid stored values", () => {
    sessionStorage.setItem(key, "not-a-number");
    expect(readStoredWidth(key, 256, 180, 480)).toBe(256);
  });

  it("clears stored width", () => {
    writeStoredWidth(key, 300);
    clearStoredWidth(key);
    expect(readStoredWidth(key, 256, 180, 480)).toBe(256);
  });
});
