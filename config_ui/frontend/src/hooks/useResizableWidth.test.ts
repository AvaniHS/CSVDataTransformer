import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { useResizableWidth } from "@/hooks/useResizableWidth";
import { BLUEPRINT_SIDEBAR_WIDTH } from "@/lib/layout/resizableWidth";

describe("useResizableWidth", () => {
  const { storageKey, defaultWidth, min, max } = BLUEPRINT_SIDEBAR_WIDTH;

  beforeEach(() => {
    sessionStorage.clear();
  });

  it("starts from the default when storage is empty", () => {
    const { result } = renderHook(() =>
      useResizableWidth({ storageKey, defaultWidth, min, max }),
    );
    expect(result.current.width).toBe(defaultWidth);
  });

  it("hydrates from sessionStorage", () => {
    sessionStorage.setItem(storageKey, "300");
    const { result } = renderHook(() =>
      useResizableWidth({ storageKey, defaultWidth, min, max }),
    );
    expect(result.current.width).toBe(300);
  });

  it("clamps and persists on setWidth", () => {
    const { result } = renderHook(() =>
      useResizableWidth({ storageKey, defaultWidth, min, max }),
    );

    act(() => {
      result.current.setWidth(999);
    });

    expect(result.current.width).toBe(max);
    expect(sessionStorage.getItem(storageKey)).toBe(String(max));
  });

  it("resets to the default width", () => {
    const { result } = renderHook(() =>
      useResizableWidth({ storageKey, defaultWidth, min, max }),
    );

    act(() => {
      result.current.setWidth(400);
    });
    act(() => {
      result.current.resetWidth();
    });

    expect(result.current.width).toBe(defaultWidth);
    expect(sessionStorage.getItem(storageKey)).toBe(String(defaultWidth));
  });
});
