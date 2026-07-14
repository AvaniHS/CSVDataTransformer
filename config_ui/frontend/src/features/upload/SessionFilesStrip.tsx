import { useMemo, useRef } from "react";

import { Button } from "@/components/ui/button";
import { useSessionFilesUi } from "@/context/SessionFilesUiContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { SessionFilesDrawer } from "@/features/upload/SessionFilesDrawer";
import { SessionFilesManageContent } from "@/features/upload/SessionFilesManageContent";
import { SessionFilesPreviewContent } from "@/features/upload/SessionFilesPreviewContent";
import {
  LOCAL_FILE_CONNECTION_LABEL,
  LOCAL_FILE_CONNECTION_TYPE,
} from "@/types/files";

function formatCount(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function shortNameList(names: string[], limit = 3): string {
  if (names.length === 0) {
    return "";
  }
  if (names.length <= limit) {
    return names.join(", ");
  }
  const shown = names.slice(0, limit).join(", ");
  return `${shown} +${names.length - limit}`;
}

/**
 * Compact session-files strip (§4.1).
 * Manage / Preview open a right drawer; deep links use SessionFilesUiContext.
 */
export function SessionFilesStrip() {
  const { sourceFiles, targetFiles } = useWorkspace();
  const {
    drawerMode,
    manageTab,
    setManageTab,
    returnFocusRef,
    openManageFiles,
    openPreview,
    closeDrawer,
  } = useSessionFilesUi();

  const manageButtonRef = useRef<HTMLButtonElement>(null);
  const previewButtonRef = useRef<HTMLButtonElement>(null);

  const sourceSummary = formatCount(sourceFiles.length, "source", "sources");
  const targetSummary = formatCount(targetFiles.length, "target", "targets");
  const sourceNames = shortNameList(sourceFiles.map((file) => file.fileName));
  const targetNames = shortNameList(targetFiles.map((file) => file.fileName));
  const isEmpty = sourceFiles.length === 0 && targetFiles.length === 0;

  const missingSampleHint = useMemo(() => {
    if (sourceFiles.length === 0) {
      return null;
    }
    const missing = sourceFiles.filter((file) => file.sampleRows.length === 0);
    if (missing.length === 0) {
      return null;
    }
    return "Re-upload sources for sample preview";
  }, [sourceFiles]);

  return (
    <>
      <section
        aria-label="Session files"
        className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 lg:px-5">
          <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-[var(--color-text)]">
              Session files
            </h2>
            <span className="rounded-md bg-[var(--color-accent-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--color-accent)]">
              {LOCAL_FILE_CONNECTION_LABEL} ({LOCAL_FILE_CONNECTION_TYPE})
            </span>
            {isEmpty ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                No files — add source & target CSVs to configure blueprints
              </p>
            ) : (
              <p
                className="truncate text-xs text-[var(--color-text-muted)]"
                title={[sourceNames, targetNames].filter(Boolean).join(" · ")}
              >
                {sourceSummary}
                {sourceNames ? ` (${sourceNames})` : ""}
                {" · "}
                {targetSummary}
                {targetNames ? ` (${targetNames})` : ""}
              </p>
            )}
            {missingSampleHint ? (
              <span className="text-xs text-[var(--color-warning)]">
                {missingSampleHint}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              ref={manageButtonRef}
              type="button"
              variant={isEmpty ? "default" : "secondary"}
              size="sm"
              onClick={() =>
                openManageFiles("sources", manageButtonRef.current)
              }
              title="Upload, edit aliases, and remove session CSV files"
            >
              {isEmpty ? "Add files" : "Manage files"}
            </Button>
            <Button
              ref={previewButtonRef}
              type="button"
              variant="ghost"
              size="sm"
              disabled={isEmpty}
              onClick={() => openPreview(previewButtonRef.current)}
              title={
                isEmpty
                  ? "Upload files before previewing schemas"
                  : "Preview column schemas and sample rows"
              }
            >
              Preview
            </Button>
          </div>
        </div>
      </section>

      <SessionFilesDrawer
        open={drawerMode !== null}
        mode={drawerMode ?? "manage"}
        onClose={closeDrawer}
        returnFocusRef={returnFocusRef}
      >
        {drawerMode === "preview" ? (
          <SessionFilesPreviewContent />
        ) : (
          <SessionFilesManageContent
            tab={manageTab}
            onTabChange={setManageTab}
          />
        )}
      </SessionFilesDrawer>
    </>
  );
}
