import { AlertTriangle } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  hasMergeKey,
  summarizeJoinConditions,
} from "@/lib/joins/conditions";
import type { JoinConditionNode } from "@/types/joins";

type JoinOnSummaryProps = {
  conditions: JoinConditionNode[];
  className?: string;
  showMergeWarning?: boolean;
};

export function JoinOnSummary({
  conditions,
  className,
  showMergeWarning = true,
}: JoinOnSummaryProps) {
  const summary = summarizeJoinConditions(conditions);
  const mergeMissing = showMergeWarning && conditions.length > 0 && !hasMergeKey(conditions);

  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2 text-xs",
        mergeMissing
          ? "border-[var(--color-error)]/40 bg-[var(--color-error-bg)]/50 text-[var(--color-text)]"
          : "border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]",
        className,
      )}
    >
      {mergeMissing ? (
        <AlertTriangle
          className="mt-0.5 size-4 shrink-0 text-[var(--color-error)]"
          aria-hidden
        />
      ) : null}
      <div className="min-w-0">
        <p className="font-medium text-[var(--color-text)]">ON</p>
        <p className="mt-0.5 break-words font-mono text-[11px] leading-relaxed">
          {summary}
        </p>
        {mergeMissing ? (
          <p className="mt-1 text-[var(--color-error)]">
            Missing column-to-column merge key.
          </p>
        ) : null}
      </div>
    </div>
  );
}
