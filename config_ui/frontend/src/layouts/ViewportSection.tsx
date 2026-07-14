import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { ViewportSectionDef } from "@/types/workspace";

type ViewportSectionProps = {
  section: ViewportSectionDef;
  children?: ReactNode;
};

export function ViewportSection({ section, children }: ViewportSectionProps) {
  const headingId = `viewport-section-${section.id}`;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]",
      )}
    >
      <header className="flex items-center justify-between border-b border-[var(--color-border-subtle)] px-4 py-3">
        <h3 id={headingId} className="text-sm font-semibold text-[var(--color-text)]">
          {section.title}
        </h3>
        <span className="text-xs text-[var(--color-text-subtle)]">
          Step {section.implementationStep}
        </span>
      </header>
      <div className="px-4 py-4 text-sm text-[var(--color-text-muted)]">
        {children ?? (
          <p className="italic">
            Section content will be implemented in checklist step{" "}
            {section.implementationStep}.
          </p>
        )}
      </div>
    </section>
  );
}
