import { useId, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";

import type { ValidationIssue, ValidationSection } from "@/types/validation";

type ValidationBannerProps = {
  issues: ValidationIssue[];
  title?: string;
  /** When set, issues for this section are listed first / preferred. */
  focusSection?: ValidationSection;
};

type BannerLine = {
  id: string;
  section: ValidationSection;
  message: string;
};

const COLLAPSED_PREVIEW = 3;

function summarizeIssues(issues: ValidationIssue[]): BannerLine[] {
  const lines: BannerLine[] = [];
  const invalidMapping = issues.filter(
    (issue) =>
      issue.section === "mapping" &&
      /has an invalid value source$/i.test(issue.message),
  );
  const consumed = new Set(invalidMapping.map((issue) => issue.id));

  if (invalidMapping.length === 1) {
    lines.push({
      id: invalidMapping[0].id,
      section: "mapping",
      message: invalidMapping[0].message,
    });
  } else if (invalidMapping.length > 1) {
    lines.push({
      id: "mapping-invalid-value-source",
      section: "mapping",
      message: `${invalidMapping.length} mapping rows have an invalid value source`,
    });
  }

  for (const issue of issues) {
    if (consumed.has(issue.id)) {
      continue;
    }
    lines.push({
      id: issue.id,
      section: issue.section,
      message: issue.message,
    });
  }

  return lines;
}

function orderIssues(
  issues: ValidationIssue[],
  focusSection?: ValidationSection,
): ValidationIssue[] {
  if (!focusSection) {
    return issues;
  }
  return [
    ...issues.filter((issue) => issue.section === focusSection),
    ...issues.filter((issue) => issue.section !== focusSection),
  ];
}

export function ValidationBanner({
  issues,
  title = "Blocking configuration errors",
  focusSection,
}: ValidationBannerProps) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();

  if (issues.length === 0) {
    return null;
  }

  const ordered = orderIssues(issues, focusSection);
  const summaryLines = summarizeIssues(ordered);
  const detailLines: BannerLine[] = ordered.map((issue) => ({
    id: issue.id,
    section: issue.section,
    message: issue.message,
  }));

  const hasMoreThanPreview = summaryLines.length > COLLAPSED_PREVIEW;
  const canExpandDetails =
    hasMoreThanPreview || detailLines.length > summaryLines.length;
  const visibleLines = expanded
    ? detailLines
    : summaryLines.slice(0, COLLAPSED_PREVIEW);
  const hiddenSummaryCount = expanded
    ? 0
    : Math.max(0, summaryLines.length - COLLAPSED_PREVIEW);

  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-error)]/30 bg-[var(--color-error-bg)] px-3 py-2 text-xs text-[var(--color-error)]"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              {title} ({issues.length})
            </p>
            {canExpandDetails ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-medium text-[var(--color-error)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-error)]"
                aria-expanded={expanded}
                aria-controls={detailsId}
                onClick={() => setExpanded((current) => !current)}
              >
                {expanded ? (
                  <>
                    Hide details
                    <ChevronUp className="size-3.5" aria-hidden />
                  </>
                ) : (
                  <>
                    Show details
                    <ChevronDown className="size-3.5" aria-hidden />
                  </>
                )}
              </button>
            ) : null}
          </div>

          <ul
            id={detailsId}
            className={
              expanded
                ? "max-h-40 list-disc space-y-0.5 overflow-y-auto pl-4"
                : "list-disc space-y-0.5 pl-4"
            }
          >
            {visibleLines.map((line) => (
              <li key={line.id} className="break-words">
                <span className="font-medium">{line.section}</span>:{" "}
                {line.message}
              </li>
            ))}
          </ul>

          {!expanded && hiddenSummaryCount > 0 ? (
            <p className="text-[var(--color-error)]/80">
              +{hiddenSummaryCount} more — use Show details
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
