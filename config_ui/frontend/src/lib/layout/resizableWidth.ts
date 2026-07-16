/** Clamp a panel width to inclusive min/max (rounded to whole pixels). */
export function clampWidth(width: number, min: number, max: number): number {
  if (!Number.isFinite(width)) {
    return min;
  }
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return Math.min(hi, Math.max(lo, Math.round(width)));
}

/** Read a persisted panel width from sessionStorage; falls back + clamps. */
export function readStoredWidth(
  storageKey: string,
  fallback: number,
  min: number,
  max: number,
): number {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (raw == null || raw === "") {
      return clampWidth(fallback, min, max);
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return clampWidth(fallback, min, max);
    }
    return clampWidth(parsed, min, max);
  } catch {
    return clampWidth(fallback, min, max);
  }
}

/** Persist a panel width (UI chrome only — not exported config JSON). */
export function writeStoredWidth(storageKey: string, width: number): void {
  try {
    sessionStorage.setItem(storageKey, String(width));
  } catch {
    // Ignore quota / private-mode failures — preference is UX-only.
  }
}

/** Clear a stored width so the next read uses the default. */
export function clearStoredWidth(storageKey: string): void {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // Ignore storage failures.
  }
}

/** Presets for shell panels (steps 54–55). */
export const BLUEPRINT_SIDEBAR_WIDTH = {
  storageKey: "config_ui_blueprint_sidebar_width",
  defaultWidth: 256,
  min: 180,
  max: 480,
} as const;

export const STEP_NAVIGATOR_WIDTH = {
  storageKey: "config_ui_step_navigator_width",
  defaultWidth: 208,
  min: 140,
  max: 320,
} as const;
