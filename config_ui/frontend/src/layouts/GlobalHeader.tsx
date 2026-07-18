import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/context/WorkspaceContext";

export function GlobalHeader() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    metadata,
    updateMetadata,
    hasBlockingErrors,
    validationReport,
    sessionStatus,
    sessionSaveStatus,
    sessionError,
    sessionId,
    g0Issues,
    exportError,
    isExporting,
    exportConfiguration,
    isImporting,
    importError,
    loadConfiguration,
    reportImportError,
    isClearingSession,
    clearSession,
  } = useWorkspace();

  const busy =
    isExporting || isImporting || isClearingSession || sessionStatus === "loading";

  const exportDisabled = hasBlockingErrors || busy || !sessionId;
  const loadDisabled = busy || !sessionId;
  const clearDisabled = busy;

  const exportTitle = hasBlockingErrors
    ? `Resolve ${validationReport.blockingCount} blocking error${validationReport.blockingCount === 1 ? "" : "s"} before export`
    : !sessionId
      ? "Waiting for session…"
      : isExporting
        ? "Exporting…"
        : "Assemble, G0-validate, and download config.json";

  const syncLabel =
    sessionStatus === "loading"
      ? "Restoring session…"
      : sessionStatus === "error"
        ? sessionError ?? "Session API unavailable"
        : sessionSaveStatus === "saving"
          ? "Saving…"
          : sessionSaveStatus === "saved"
            ? "Saved"
            : sessionSaveStatus === "error"
              ? "Save failed"
              : null;

  async function handleLoadFile(file: File) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        reportImportError("Config file must be a JSON object");
        return;
      }
      await loadConfiguration(parsed as Record<string, unknown>);
    } catch (error) {
      reportImportError(
        error instanceof SyntaxError
          ? "Invalid JSON — could not parse config file"
          : error instanceof Error
            ? error.message
            : "Failed to read config file",
      );
    }
  }

  return (
    <header className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
      <div className="flex flex-wrap items-end gap-4 px-4 py-3 lg:px-5">
        <div className="mr-auto min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-subtle)]">
            CSV Data Transformer
          </p>
          <h1 className="text-base font-semibold text-[var(--color-text)]">
            Config Builder
          </h1>
        </div>

        <div className="grid w-full gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[36rem]">
          <label className="grid gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              migration_id
            </span>
            <Input
              value={metadata.migrationId}
              onChange={(event) =>
                updateMetadata({ migrationId: event.target.value })
              }
              aria-label="migration_id"
              autoComplete="off"
            />
          </label>
          <label className="grid gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              client_id
            </span>
            <Input
              value={metadata.clientId}
              onChange={(event) =>
                updateMetadata({ clientId: event.target.value })
              }
              aria-label="client_id"
              autoComplete="off"
            />
          </label>
          <label className="grid gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              version
            </span>
            <Input
              value={metadata.version}
              onChange={(event) =>
                updateMetadata({ version: event.target.value })
              }
              aria-label="version"
              autoComplete="off"
            />
          </label>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {syncLabel ? (
            <span
              className={
                sessionStatus === "error" || sessionSaveStatus === "error"
                  ? "text-xs text-[var(--color-error)]"
                  : "text-xs text-[var(--color-text-subtle)]"
              }
              title={sessionError ?? undefined}
            >
              {syncLabel}
            </span>
          ) : null}
          {hasBlockingErrors ? (
            <span
              className="rounded-md bg-[var(--color-error-bg)] px-2 py-1 text-xs font-medium text-[var(--color-error)]"
              title={validationReport.issues
                .slice(0, 8)
                .map((issue) => `${issue.blueprintLabel}: ${issue.message}`)
                .join("\n")}
            >
              {validationReport.blockingCount} blocking error
              {validationReport.blockingCount === 1 ? "" : "s"}
            </span>
          ) : null}
          {g0Issues.length > 0 || exportError || importError ? (
            <span
              className="max-w-md truncate rounded-md bg-[var(--color-error-bg)] px-2 py-1 text-xs font-medium text-[var(--color-error)]"
              title={
                [
                  importError,
                  exportError,
                  ...g0Issues.map(
                    (issue) =>
                      `${issue.blueprintLabel} · ${issue.section}: ${issue.message}`,
                  ),
                ]
                  .filter(Boolean)
                  .join("\n") || undefined
              }
            >
              {importError
                ? `Import failed: ${importError}`
                : g0Issues.length > 0
                  ? `G0: ${g0Issues.length} issue${g0Issues.length === 1 ? "" : "s"}`
                  : exportError}
            </span>
          ) : null}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) {
                void handleLoadFile(file);
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={clearDisabled}
            title="Discard this session and start fresh"
            onClick={() => {
              void clearSession();
            }}
          >
            {isClearingSession ? "Clearing…" : "Clear session"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={loadDisabled}
            title={
              loadDisabled
                ? "Waiting for session…"
                : "Load an existing config.json into this session"
            }
            onClick={() => fileInputRef.current?.click()}
          >
            {isImporting ? "Loading…" : "Load config"}
          </Button>
          <Button
            type="button"
            disabled={exportDisabled}
            title={exportTitle}
            onClick={() => {
              void exportConfiguration();
            }}
          >
            {isExporting ? "Exporting…" : "Export Configuration"}
          </Button>
        </div>
      </div>
    </header>
  );
}
