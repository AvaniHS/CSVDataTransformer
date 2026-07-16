import { useCallback, useState } from "react";

import {
  clampWidth,
  readStoredWidth,
  writeStoredWidth,
} from "@/lib/layout/resizableWidth";

export type UseResizableWidthOptions = {
  storageKey: string;
  defaultWidth: number;
  min: number;
  max: number;
};

export type UseResizableWidthResult = {
  width: number;
  min: number;
  max: number;
  defaultWidth: number;
  setWidth: (next: number) => void;
  resetWidth: () => void;
};

/**
 * Session-persisted panel width with min/max clamps (shell chrome only).
 */
export function useResizableWidth({
  storageKey,
  defaultWidth,
  min,
  max,
}: UseResizableWidthOptions): UseResizableWidthResult {
  const [width, setWidthState] = useState(() =>
    readStoredWidth(storageKey, defaultWidth, min, max),
  );

  const setWidth = useCallback(
    (next: number) => {
      const clamped = clampWidth(next, min, max);
      setWidthState(clamped);
      writeStoredWidth(storageKey, clamped);
    },
    [max, min, storageKey],
  );

  const resetWidth = useCallback(() => {
    const clamped = clampWidth(defaultWidth, min, max);
    setWidthState(clamped);
    writeStoredWidth(storageKey, clamped);
  }, [defaultWidth, max, min, storageKey]);

  return {
    width,
    min,
    max,
    defaultWidth,
    setWidth,
    resetWidth,
  };
}
