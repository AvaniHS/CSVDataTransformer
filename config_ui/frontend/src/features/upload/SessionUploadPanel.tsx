import { useState } from "react";

import { useWorkspace } from "@/context/WorkspaceContext";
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
import {
  LOCAL_FILE_CONNECTION_LABEL,
  LOCAL_FILE_CONNECTION_TYPE,
} from "@/types/files";

export function SessionUploadPanel() {
  const {
    sourceFiles,
    targetFiles,
    uploadSourceFiles,
    uploadTargetFiles,
    updateSourceAlias,
    removeSourceFile,
    removeTargetFile,
  } = useWorkspace();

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
    <section
      aria-label="Session file upload"
      className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
    >
      <div className="max-h-[40vh] overflow-y-auto px-4 py-3 lg:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-[var(--color-text)]">
            Session files
          </h2>
          <span className="rounded-full bg-[var(--color-accent-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--color-accent)]">
            {LOCAL_FILE_CONNECTION_LABEL} ({LOCAL_FILE_CONNECTION_TYPE})
          </span>
        </div>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          Upload source and target CSVs at session level. Parsed headers are
          cached for blueprint configuration.
        </p>

        {uploadError ? (
          <div className="mt-3">
            <UploadErrorBanner message={uploadError} />
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
              Source CSVs
            </h3>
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
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
              Target CSV templates
            </h3>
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
          </div>
        </div>
      </div>
    </section>
  );
}
