import { AlertTriangle, Trash2, Upload } from "lucide-react";

import { SchemaPreviewTable } from "@/components/SchemaPreviewTable";
import { Button } from "@/components/ui/button";
import type { UploadedTargetFile } from "@/types/files";

type TargetFileCardProps = {
  file: UploadedTargetFile;
  onRemove: (id: string) => void;
};

export function TargetFileCard({ file, onRemove }: TargetFileCardProps) {
  const stripped = file.dataRowsStripped > 0;

  return (
    <article className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-sm font-medium text-[var(--color-text)]">
            {file.fileName}
          </h4>
          <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
            {file.columns.length} target column
            {file.columns.length === 1 ? "" : "s"}
          </p>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
          onClick={() => onRemove(file.id)}
          aria-label={`Remove ${file.fileName}`}
          title="Remove file"
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>

      {stripped ? (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-md border border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Target templates should be header-only. Stripped{" "}
            <strong>{file.dataRowsStripped}</strong> data row
            {file.dataRowsStripped === 1 ? "" : "s"} from this file.
          </span>
        </div>
      ) : (
        <p className="mt-3 text-xs text-[var(--color-success)]">
          Header-only target template — no data rows found.
        </p>
      )}

      <div className="mt-3">
        <p className="mb-2 text-xs font-medium text-[var(--color-text-muted)]">
          Target schema preview
        </p>
        <SchemaPreviewTable
          columns={file.columns}
          emptyMessage="No columns found."
        />
      </div>
    </article>
  );
}

type TargetUploadZoneProps = {
  onSelectFiles: (files: FileList) => void;
  isUploading: boolean;
};

export function TargetUploadZone({
  onSelectFiles,
  isUploading,
}: TargetUploadZoneProps) {
  return (
    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-subtle)]/30">
      <Upload className="size-5 text-[var(--color-accent)]" aria-hidden />
      <span className="text-sm font-medium text-[var(--color-text)]">
        Upload target CSV template
      </span>
      <span className="text-xs text-[var(--color-text-muted)]">
        Headers define output columns — data rows are stripped with a warning
      </span>
      <input
        type="file"
        accept=".csv,text/csv"
        multiple
        className="sr-only"
        disabled={isUploading}
        onChange={(event) => {
          if (event.target.files) {
            onSelectFiles(event.target.files);
            event.target.value = "";
          }
        }}
      />
    </label>
  );
}

export function TargetFilesEmptyState() {
  return (
    <p className="text-xs text-[var(--color-text-muted)]">
      No target templates uploaded yet.
    </p>
  );
}
