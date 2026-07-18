import { Check } from "lucide-react";

import { HorizontalResizeHandle } from "@/components/HorizontalResizeHandle";
import { useResizableWidth } from "@/hooks/useResizableWidth";
import { STEP_NAVIGATOR_WIDTH } from "@/lib/layout/resizableWidth";
import { cn } from "@/lib/utils";
import type { ViewportSectionId } from "@/types/workspace";

export type NavigatorStepItem = {
  id: ViewportSectionId;
  title: string;
  unlocked: boolean;
  ready: boolean;
  summary: string;
  lockReason?: string;
};

type BlueprintStepNavigatorProps = {
  steps: NavigatorStepItem[];
  currentStepId: ViewportSectionId;
  onSelectStep: (stepId: ViewportSectionId) => void;
};

/**
 * In-viewport step rail (§4.3) — highlight current, gray locked, click to jump.
 * Width is drag-resizable vs the step body (§4.4 / step 55).
 */
export function BlueprintStepNavigator({
  steps,
  currentStepId,
  onSelectStep,
}: BlueprintStepNavigatorProps) {
  const { width, min, max, setWidth, resetWidth } =
    useResizableWidth(STEP_NAVIGATOR_WIDTH);

  return (
    <div className="flex min-h-0 shrink-0">
      <nav
        aria-label="Blueprint configuration steps"
        data-testid="blueprint-step-navigator"
        className="flex min-h-0 shrink-0 flex-col gap-0.5 overflow-hidden bg-[var(--color-surface)] p-2"
        style={{ width }}
      >
        <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
          Steps
        </p>
        <ol className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {steps.map((step, index) => {
            const isCurrent = step.id === currentStepId;
            const locked = !step.unlocked;

            return (
              <li key={step.id}>
                <button
                  type="button"
                  disabled={locked}
                  aria-current={isCurrent ? "step" : undefined}
                  title={
                    locked
                      ? step.lockReason
                      : `${step.title} — ${step.summary}`
                  }
                  onClick={() => {
                    if (!locked) {
                      onSelectStep(step.id);
                    }
                  }}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2 py-2 text-left text-xs transition-colors",
                    locked &&
                      "cursor-not-allowed text-[var(--color-text-subtle)] opacity-55",
                    !locked &&
                      !isCurrent &&
                      "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]",
                    isCurrent &&
                      "bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)] ring-1 ring-[var(--color-accent)]/30",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                      isCurrent &&
                        "bg-[var(--color-accent)] text-[var(--color-surface)]",
                      !isCurrent &&
                        step.ready &&
                        "bg-[var(--color-success-bg)] text-[var(--color-success)]",
                      !isCurrent &&
                        !step.ready &&
                        !locked &&
                        "bg-[var(--color-surface-muted)] text-[var(--color-text-subtle)]",
                      locked &&
                        "bg-[var(--color-surface-muted)] text-[var(--color-text-subtle)]",
                    )}
                    aria-hidden
                  >
                    {step.ready && !isCurrent ? (
                      <Check className="size-3" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{step.title}</span>
                    <span
                      className={cn(
                        "mt-0.5 block truncate text-[10px] font-normal",
                        isCurrent
                          ? "text-[var(--color-accent)]/80"
                          : "text-[var(--color-text-subtle)]",
                      )}
                    >
                      {locked ? "Locked" : step.summary}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <HorizontalResizeHandle
        width={width}
        min={min}
        max={max}
        onWidthChange={setWidth}
        onReset={resetWidth}
        aria-label="Resize step navigator"
        className="bg-[var(--color-surface)]"
      />
    </div>
  );
}
