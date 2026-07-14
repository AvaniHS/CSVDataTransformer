import { AlertTriangle } from "lucide-react";

import type { ValidationIssue } from "@/types/validation";

type ValidationBannerProps = {
  issues: ValidationIssue[];
  title?: string;
};

export function ValidationBanner({
  issues,
  title = "Blocking configuration errors",
}: ValidationBannerProps) {
  if (issues.length === 0) {
    return null;
  }

  const preview = issues.slice(0, 5);

  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-error)]/30 bg-[var(--color-error-bg)] px-3 py-2 text-xs text-[var(--color-error)]"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 space-y-1">
          <p className="font-medium">
            {title} ({issues.length})
          </p>
          <ul className="list-disc space-y-0.5 pl-4">
            {preview.map((issue) => (
              <li key={issue.id}>
                <span className="font-medium">{issue.section}</span>:{" "}
                {issue.message}
              </li>
            ))}
          </ul>
          {issues.length > preview.length ? (
            <p className="text-[var(--color-error)]/80">
              +{issues.length - preview.length} more
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
