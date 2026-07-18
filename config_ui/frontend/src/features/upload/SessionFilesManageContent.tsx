import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  SourceFileCard,
  SourceFilesEmptyState,
  SourceUploadZone,
  UploadErrorBanner,
} from "@/features/upload/SourceFileCard";
import {
  TargetFileCard,
  TargetFilesEmptyState,
  TargetUploadZone,
} from "@/features/upload/TargetFileCard";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/utils";

export type ManageFilesTab = "sources" | "targets";

type SessionFilesManageContentProps = {
  tab: ManageFilesTab;
  onTabChange: (tab: ManageFilesTab) => void;
};

/**
 * Manage files drawer body (§4.1 / step 32).
 * Tabs Sources | Targets — upload, alias, remove (no schema tables; use Preview).
 */
export function SessionFilesManageContent({
  tab,
  onTabChange,
}: SessionFilesManageContentProps) {
  const {
    sourceFiles,
    targetFiles,
    uploadSourceFiles,
    uploadTargetFiles,
    updateSourceAlias,
    removeSourceFile,
    removeTargetFile,
  } = useWorkspace();

  const tablistId = useId();
  const sourcesPanelId = useId();
  const targetsPanelId = useId();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  async function handleSourceUpload(files: FileList) {
    setUploadError(null);
    setIsUploading(true);
    try {
      await uploadSourceFiles(files);
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "Source upload failed.",
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function handleTargetUpload(files: FileList) {
    setUploadError(null);
    setIsUploading(true);
    try {
      await uploadTargetFiles(files);
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "Target upload failed.",
      );
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <p className="shrink-0 text-xs text-[var(--color-text-muted)]">
        Upload or update session CSVs. Aliases feed blueprint source pickers;
        target headers define output columns. Use Preview on the strip for
        schema inspection.
      </p>

      {uploadError ? <UploadErrorBanner message={uploadError} /> : null}

      <div
        role="tablist"
        aria-label="Manage file type"
        id={tablistId}
        className="flex shrink-0 gap-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-1"
      >
        <TabButton
          id={`${tablistId}-sources`}
          controls={sourcesPanelId}
          selected={tab === "sources"}
          onSelect={() => onTabChange("sources")}
          label={`Sources (${sourceFiles.length})`}
        />
        <TabButton
          id={`${tablistId}-targets`}
          controls={targetsPanelId}
          selected={tab === "targets"}
          onSelect={() => onTabChange("targets")}
          label={`Targets (${targetFiles.length})`}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "sources" ? (
          <section
            role="tabpanel"
            id={sourcesPanelId}
            aria-labelledby={`${tablistId}-sources`}
            className="space-y-3"
          >
            <SourceUploadZone
              onSelectFiles={handleSourceUpload}
              isUploading={isUploading}
            />
            {sourceFiles.length === 0 ? (
              <SourceFilesEmptyState />
            ) : (
              <div className="space-y-3">
                {sourceFiles.map((file) => (
                  <SourceFileCard
                    key={file.id}
                    file={file}
                    onAliasChange={updateSourceAlias}
                    onRemove={removeSourceFile}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <section
            role="tabpanel"
            id={targetsPanelId}
            aria-labelledby={`${tablistId}-targets`}
            className="space-y-3"
          >
            <TargetUploadZone
              onSelectFiles={handleTargetUpload}
              isUploading={isUploading}
            />
            {targetFiles.length === 0 ? (
              <TargetFilesEmptyState />
            ) : (
              <div className="space-y-3">
                {targetFiles.map((file) => (
                  <TargetFileCard
                    key={file.id}
                    file={file}
                    onRemove={removeTargetFile}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

type TabButtonProps = {
  id: string;
  controls: string;
  selected: boolean;
  onSelect: () => void;
  label: string;
};

function TabButton({
  id,
  controls,
  selected,
  onSelect,
  label,
}: TabButtonProps) {
  return (
    <Button
      type="button"
      role="tab"
      id={id}
      aria-selected={selected}
      aria-controls={controls}
      tabIndex={selected ? 0 : -1}
      variant="ghost"
      size="sm"
      className={cn(
        "h-8 flex-1 rounded-sm px-3 text-xs font-medium",
        selected
          ? "bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm"
          : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]",
      )}
      onClick={onSelect}
    >
      {label}
    </Button>
  );
}
