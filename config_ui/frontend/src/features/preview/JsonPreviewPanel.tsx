import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/context/WorkspaceContext";

export function JsonPreviewPanel() {
  const { compiledConfigJson, hasBlockingErrors, validationReport } =
    useWorkspace();
  const [open, setOpen] = useState(true);

  const byteSize = useMemo(
    () => new TextEncoder().encode(compiledConfigJson).length,
    [compiledConfigJson],
  );

  return (
    <section
      aria-label="Engine JSON preview"
      className="shrink-0 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
    >
      <div className="flex items-center gap-2 border-b border-[var(--color-border-subtle)] px-4 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
          Config JSON preview
        </h2>
        <span className="text-xs text-[var(--color-text-subtle)]">
          {(byteSize / 1024).toFixed(1)} KB · client adapter (§7)
        </span>
        {hasBlockingErrors ? (
          <span className="rounded-md bg-[var(--color-warning-bg)] px-2 py-0.5 text-xs text-[var(--color-warning)]">
            {validationReport.blockingCount} blocking issue
            {validationReport.blockingCount === 1 ? "" : "s"} — preview still
            updates
          </span>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto h-8 px-2"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-controls="json-preview-body"
        >
          {open ? (
            <>
              <ChevronDown className="size-4" aria-hidden />
              Collapse
            </>
          ) : (
            <>
              <ChevronUp className="size-4" aria-hidden />
              Expand
            </>
          )}
        </Button>
      </div>

      {open ? (
        <pre
          id="json-preview-body"
          className="max-h-56 overflow-auto bg-[var(--color-surface-muted)] px-4 py-3 font-mono text-xs leading-relaxed text-[var(--color-text)]"
        >
          {compiledConfigJson}
        </pre>
      ) : null}
    </section>
  );
}
