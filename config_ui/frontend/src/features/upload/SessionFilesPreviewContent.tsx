import { useEffect, useMemo, useState } from "react";

import { SchemaPreviewTable } from "@/components/SchemaPreviewTable";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/utils";
import type { ColumnSchema } from "@/types/files";

/** Matches backend upload sample cap (`_SAMPLE_ROW_LIMIT`). */
export const PREVIEW_SAMPLE_ROW_LIMIT = 5;

/** Above this count, prefer sticky table headers over wrapping chips. */
const CHIP_COLUMN_SOFT_LIMIT = 24;

type PreviewKind = "source" | "target";

type PreviewListItem = {
  key: string;
  kind: PreviewKind;
  label: string;
  secondary: string;
  columns: ColumnSchema[];
  sampleRows: Record<string, string>[];
};

/**
 * Preview wide-sheet body (§4.1 / steps 33–35).
 * File list + read-only schema detail — no edit controls.
 */
export function SessionFilesPreviewContent() {
  const { sourceFiles, targetFiles } = useWorkspace();

  const items = useMemo<PreviewListItem[]>(() => {
    const sources: PreviewListItem[] = sourceFiles.map((file) => ({
      key: `source:${file.id}`,
      kind: "source",
      label: file.fileName,
      secondary: `alias · ${file.alias}`,
      columns: file.columns,
      sampleRows: file.sampleRows.slice(0, PREVIEW_SAMPLE_ROW_LIMIT),
    }));
    const targets: PreviewListItem[] = targetFiles.map((file) => ({
      key: `target:${file.id}`,
      kind: "target",
      label: file.fileName,
      secondary: "target template · headers only",
      columns: file.columns,
      sampleRows: [],
    }));
    return [...sources, ...targets];
  }, [sourceFiles, targetFiles]);

  const sourceItems = items.filter((item) => item.kind === "source");
  const targetItems = items.filter((item) => item.kind === "target");

  const [selectedKey, setSelectedKey] = useState("");

  useEffect(() => {
    if (items.length === 0) {
      setSelectedKey("");
      return;
    }
    if (!items.some((item) => item.key === selectedKey)) {
      setSelectedKey(items[0].key);
    }
  }, [items, selectedKey]);

  const selection = items.find((item) => item.key === selectedKey) ?? null;

  if (items.length === 0) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]">
        No files to preview. Use Manage files to upload sources or target
        templates.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--color-text-muted)]">
          Read-only schema view. Sources include up to {PREVIEW_SAMPLE_ROW_LIMIT}{" "}
          sample rows; targets are headers only. Wide files scroll
          horizontally; column headers stay locked while you scroll down.
        </p>
        <span className="rounded-md bg-[var(--color-surface-muted)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
          Read-only
        </span>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[minmax(10rem,14rem)_minmax(0,1fr)]">
        <nav
          aria-label="Session files to preview"
          className="flex max-h-36 shrink-0 flex-col gap-3 overflow-y-auto rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/50 p-2 md:max-h-none"
        >
          {sourceItems.length > 0 ? (
            <FileGroup
              heading="Sources"
              items={sourceItems}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
            />
          ) : null}
          {targetItems.length > 0 ? (
            <FileGroup
              heading="Targets"
              items={targetItems}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
            />
          ) : null}
        </nav>

        <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          {selection ? <PreviewDetail item={selection} /> : null}
        </div>
      </div>
    </div>
  );
}

type FileGroupProps = {
  heading: string;
  items: PreviewListItem[];
  selectedKey: string;
  onSelect: (key: string) => void;
};

function FileGroup({ heading, items, selectedKey, onSelect }: FileGroupProps) {
  return (
    <div className="space-y-1">
      <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
        {heading}
      </p>
      <ul className="space-y-0.5">
        {items.map((item) => {
          const selected = item.key === selectedKey;
          return (
            <li key={item.key}>
              <button
                type="button"
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "w-full rounded-md px-2 py-1.5 text-left transition-colors",
                  selected
                    ? "bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm ring-1 ring-[var(--color-border-subtle)]"
                    : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]/70 hover:text-[var(--color-text)]",
                )}
                onClick={() => onSelect(item.key)}
              >
                <span className="block truncate text-xs font-medium">
                  {item.label}
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-[var(--color-text-subtle)]">
                  {item.secondary}
                  {item.columns.length > 0
                    ? ` · ${item.columns.length} cols`
                    : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type PreviewDetailProps = {
  item: PreviewListItem;
};

function PreviewDetail({ item }: PreviewDetailProps) {
  const isSource = item.kind === "source";
  const columnCount = item.columns.length;
  const showChipList = columnCount > 0 && columnCount <= CHIP_COLUMN_SOFT_LIMIT;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <header className="shrink-0 space-y-1">
        <h3 className="truncate text-sm font-semibold text-[var(--color-text)]">
          {item.label}
        </h3>
        <p className="text-xs text-[var(--color-text-muted)]">
          {item.secondary}
          {" · "}
          {columnCount} column{columnCount === 1 ? "" : "s"}
          {isSource
            ? ` · ${item.sampleRows.length} sample row${
                item.sampleRows.length === 1 ? "" : "s"
              }`
            : null}
        </p>
      </header>

      {showChipList ? <ColumnList columns={item.columns} /> : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <p className="shrink-0 text-xs font-medium text-[var(--color-text-muted)]">
          {isSource ? "Sample rows" : "Target headers"}
        </p>
        <SchemaPreviewTable
          columns={item.columns}
          rows={isSource ? item.sampleRows : []}
          emptyMessage={
            isSource
              ? "No sample rows for this source. Re-upload the file to capture a preview."
              : "Header-only target — no data rows."
          }
          maxBodyHeightClassName="min-h-0 flex-1"
          className="min-h-[12rem]"
        />
      </div>
    </div>
  );
}

function ColumnList({ columns }: { columns: ColumnSchema[] }) {
  return (
    <div className="shrink-0 space-y-2">
      <p className="text-xs font-medium text-[var(--color-text-muted)]">
        Columns
      </p>
      <ul className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
        {columns.map((column) => (
          <li
            key={column.name}
            className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-2 py-1 text-[11px] text-[var(--color-text)]"
          >
            <span className="font-medium">{column.name}</span>
            <span className="ml-1 text-[var(--color-text-subtle)]">
              {column.inferredType}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
