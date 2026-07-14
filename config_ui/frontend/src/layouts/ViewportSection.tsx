import type { ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ViewportSectionDef } from "@/types/workspace";

type ViewportSectionProps = {
  section: ViewportSectionDef;
  children?: ReactNode;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  /** Optional one-line hint when collapsed. */
  collapsedSummary?: string;
};

export function ViewportSection({
  section,
  children,
  expanded,
  onExpandedChange,
  collapsedSummary,
}: ViewportSectionProps) {
  const headingId = `viewport-section-${section.id}`;
  const panelId = `${headingId}-panel`;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]",
      )}
    >
      <h3 className="m-0">
        <button
          type="button"
          id={headingId}
          aria-expanded={expanded}
          aria-controls={panelId}
          className="flex w-full items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--color-surface-muted)]/60"
          onClick={() => onExpandedChange(!expanded)}
        >
          {expanded ? (
            <ChevronDown
              className="size-4 shrink-0 text-[var(--color-text-subtle)]"
              aria-hidden
            />
          ) : (
            <ChevronRight
              className="size-4 shrink-0 text-[var(--color-text-subtle)]"
              aria-hidden
            />
          )}
          <span className="min-w-0 flex-1 text-sm font-semibold text-[var(--color-text)]">
            {section.title}
          </span>
          {!expanded && collapsedSummary ? (
            <span className="hidden max-w-[40%] truncate text-xs text-[var(--color-text-muted)] sm:inline">
              {collapsedSummary}
            </span>
          ) : null}
          <span className="shrink-0 text-xs text-[var(--color-text-subtle)]">
            Step {section.implementationStep}
          </span>
        </button>
      </h3>
      {expanded ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={headingId}
          className="border-t border-[var(--color-border-subtle)] px-4 py-4 text-sm text-[var(--color-text-muted)]"
        >
          {children ?? (
            <p className="italic">
              Section content will be implemented in checklist step{" "}
              {section.implementationStep}.
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
}
