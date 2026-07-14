import { AlertTriangle, Trash2, Upload } from "lucide-react";

import { SchemaPreviewTable } from "@/components/SchemaPreviewTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UploadedSourceFile } from "@/types/files";

type SourceFileCardProps = {
  file: UploadedSourceFile;
  onAliasChange: (id: string, alias: string) => void;
  onRemove: (id: string) => void;
};

export function SourceFileCard({
  file,
  onAliasChange,
  onRemove,
}: SourceFileCardProps) {
  return (
    <article className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-sm font-medium text-[var(--color-text)]">
            {file.fileName}
          </h4>
          <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
            {file.columns.length} column{file.columns.length === 1 ? "" : "s"}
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

      <label className="mt-3 grid gap-1 text-xs">
        <span className="font-medium text-[var(--color-text-muted)]">Alias</span>
        <Input
          value={file.alias}
          onChange={(event) => onAliasChange(file.id, event.target.value)}
          aria-label={`Alias for ${file.fileName}`}
          autoComplete="off"
        />
      </label>

      <div className="mt-3">
        <p className="mb-2 text-xs font-medium text-[var(--color-text-muted)]">
          Schema preview
        </p>
        <SchemaPreviewTable
          columns={file.columns}
          rows={file.sampleRows}
          emptyMessage="No data rows in file."
        />
      </div>
    </article>
  );
}

type SourceUploadZoneProps = {
  onSelectFiles: (files: FileList) => void;
  isUploading: boolean;
};

export function SourceUploadZone({
  onSelectFiles,
  isUploading,
}: SourceUploadZoneProps) {
  return (
    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-subtle)]/30">
      <Upload className="size-5 text-[var(--color-accent)]" aria-hidden />
      <span className="text-sm font-medium text-[var(--color-text)]">
        Upload source CSV
      </span>
      <span className="text-xs text-[var(--color-text-muted)]">
        Header row required — column names and sample types are inferred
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

export function SourceFilesEmptyState() {
  return (
    <p className="text-xs text-[var(--color-text-muted)]">
      No source files uploaded yet.
    </p>
  );
}

export function UploadErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-[var(--color-error)]/30 bg-[var(--color-error-bg)] px-3 py-2 text-xs text-[var(--color-error)]"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}
