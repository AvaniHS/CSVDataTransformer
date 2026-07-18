import { useRef, type KeyboardEvent, type PointerEvent } from "react";

import { clampWidth } from "@/lib/layout/resizableWidth";
import { cn } from "@/lib/utils";

export type HorizontalResizeHandleProps = {
  width: number;
  onWidthChange: (width: number) => void;
  onReset: () => void;
  min: number;
  max: number;
  /**
   * Which side of the handle the resizable panel sits on.
   * `start` = left panel grows when dragging right (Blueprints / step nav).
   */
  panelSide?: "start" | "end";
  /** Keyboard ArrowLeft / ArrowRight nudge in pixels. */
  nudgeStep?: number;
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
};

/**
 * Thin vertical divider for Cursor-style horizontal panel resize (§4.4 / step 53).
 */
export function HorizontalResizeHandle({
  width,
  onWidthChange,
  onReset,
  min,
  max,
  panelSide = "start",
  nudgeStep = 8,
  disabled = false,
  "aria-label": ariaLabel = "Resize panel",
  className,
}: HorizontalResizeHandleProps) {
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);

  const applyDelta = (clientX: number, startX: number, startWidth: number) => {
    const delta = clientX - startX;
    const next =
      panelSide === "start" ? startWidth + delta : startWidth - delta;
    onWidthChange(clampWidth(next, min, max));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    const target = event.currentTarget;
    if (typeof target.releasePointerCapture === "function") {
      try {
        target.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer may already be released.
      }
    }
    document.body.style.removeProperty("cursor");
    document.body.style.removeProperty("user-select");
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) {
      return;
    }
    event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: width,
    };
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    applyDelta(event.clientX, drag.startX, drag.startWidth);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      onWidthChange(min);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      onWidthChange(max);
      return;
    }

    const shrink =
      (event.key === "ArrowLeft" && panelSide === "start") ||
      (event.key === "ArrowRight" && panelSide === "end");
    const grow =
      (event.key === "ArrowRight" && panelSide === "start") ||
      (event.key === "ArrowLeft" && panelSide === "end");

    if (shrink) {
      event.preventDefault();
      onWidthChange(clampWidth(width - nudgeStep, min, max));
    } else if (grow) {
      event.preventDefault();
      onWidthChange(clampWidth(width + nudgeStep, min, max));
    }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : 0}
      className={cn(
        "group relative z-10 w-1 shrink-0 touch-none outline-none",
        disabled ? "cursor-default" : "cursor-col-resize",
        className,
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => {
        if (!disabled) {
          onReset();
        }
      }}
      onKeyDown={onKeyDown}
    >
      {/* Wider hit target than the 1px visual line */}
      <span
        aria-hidden
        className="absolute inset-y-0 -left-1.5 -right-1.5"
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--color-border-subtle)] transition-colors",
          !disabled &&
            "group-hover:bg-[var(--color-border)] group-focus-visible:bg-[var(--color-accent)] group-active:bg-[var(--color-accent)]",
        )}
      />
    </div>
  );
}
