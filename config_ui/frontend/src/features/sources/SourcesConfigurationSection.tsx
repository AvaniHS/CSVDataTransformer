import { useMemo } from "react";

import { SchemaPreviewTable } from "@/components/SchemaPreviewTable";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/context/WorkspaceContext";
import type { ComboboxOption } from "@/lib/combobox";
import { issuesForSection } from "@/lib/validation/cascade";
import { cn } from "@/lib/utils";
import { LOCAL_FILE_CONNECTION_REF } from "@/types/files";

export function SourcesConfigurationSection() {
  const {
    activeBlueprint,
    sourceFiles,
    updateRootSourceFile,
    updateRootAlias,
    setSourceIncluded,
    activeBlueprintIssues,
  } = useWorkspace();

  const sourceOptions = useMemo<ComboboxOption[]>(
    () =>
      sourceFiles.map((file) => ({
        value: file.id,
        label: file.fileName,
        keywords: `${file.alias} ${file.columns.map((column) => column.name).join(" ")}`,
      })),
    [sourceFiles],
  );

  const rootSourceFile = useMemo(
    () =>
      sourceFiles.find(
        (file) => file.id === activeBlueprint.sources.rootSourceFileId,
      ) ?? null,
    [activeBlueprint.sources.rootSourceFileId, sourceFiles],
  );

  const sourceIssues = useMemo(
    () =>
      issuesForSection(
        activeBlueprintIssues,
        activeBlueprint.id,
        "sources",
      ),
    [activeBlueprint.id, activeBlueprintIssues],
  );

  const hasSourceFiles = sourceFiles.length > 0;
  const rootMissing =
    Boolean(activeBlueprint.sources.rootSourceFileId) && !rootSourceFile;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">
        Choose the root source file and alias for this blueprint. Additional
        files can be joined in the Joins section.
      </p>

      {sourceIssues.length > 0 ? (
        <p
          role="status"
          className="rounded-md border border-[var(--color-error)]/30 bg-[var(--color-error-bg)] px-3 py-2 text-xs text-[var(--color-error)]"
        >
          {sourceIssues[0].message}
          {sourceIssues.length > 1
            ? ` (+${sourceIssues.length - 1} more)`
            : ""}
        </p>
      ) : null}

      {!hasSourceFiles ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Upload source CSVs in Session files before configuring sources.
        </div>
      ) : (
        <>
          <div
            className={cn(
              "grid gap-4 rounded-md lg:grid-cols-2",
              rootMissing &&
                "border border-[var(--color-error)]/40 bg-[var(--color-error-bg)]/40 p-3",
            )}
          >
            <label className="grid gap-1 text-xs">
              <span className="font-medium text-[var(--color-text-muted)]">
                Root source file
              </span>
              <SearchableCombobox
                options={sourceOptions}
                value={activeBlueprint.sources.rootSourceFileId}
                onValueChange={updateRootSourceFile}
                placeholder="Select source CSV…"
                emptyMessage="No matches"
                aria-label="Root source file"
              />
              <span className="text-[var(--color-text-subtle)]">
                Maps to{" "}
                <code className="font-mono">sources.root_table.file_name</code>
              </span>
            </label>

            <label className="grid gap-1 text-xs">
              <span className="font-medium text-[var(--color-text-muted)]">
                Root alias
              </span>
              <Input
                value={activeBlueprint.sources.rootAlias}
                onChange={(event) => updateRootAlias(event.target.value)}
                placeholder="emp"
                aria-label="Root source alias"
                autoComplete="off"
                disabled={!activeBlueprint.sources.rootSourceFileId}
              />
              <span className="text-[var(--color-text-subtle)]">
                Maps to{" "}
                <code className="font-mono">sources.root_table.alias</code> —
                saved per blueprint
              </span>
            </label>
          </div>

          {rootSourceFile ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--color-text-muted)]">
                Root schema preview
              </p>
              <SchemaPreviewTable
                columns={rootSourceFile.columns}
                rows={rootSourceFile.sampleRows}
                emptyMessage="No sample rows."
              />
              <p className="font-mono text-xs text-[var(--color-text-subtle)]">
                connection_ref: {LOCAL_FILE_CONNECTION_REF} · file_name:{" "}
                {rootSourceFile.fileName}
              </p>
            </div>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
              Blueprint source files
            </legend>
            <p className="text-xs text-[var(--color-text-muted)]">
              Select which uploaded sources belong to this blueprint. The root
              file is always included.
            </p>
            <ul className="divide-y divide-[var(--color-border-subtle)] rounded-md border border-[var(--color-border-subtle)]">
              {sourceFiles.map((file) => {
                const isRoot = file.id === activeBlueprint.sources.rootSourceFileId;
                const isIncluded =
                  activeBlueprint.sources.includedSourceFileIds.includes(
                    file.id,
                  );

                return (
                  <li
                    key={file.id}
                    className="flex items-center gap-3 px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      id={`source-include-${file.id}`}
                      checked={isIncluded}
                      disabled={isRoot}
                      onChange={(event) =>
                        setSourceIncluded(file.id, event.target.checked)
                      }
                      className="size-4 rounded border-[var(--color-border)]"
                    />
                    <label
                      htmlFor={`source-include-${file.id}`}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <span className="font-medium text-[var(--color-text)]">
                        {file.fileName}
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--color-text-subtle)]">
                        session alias: {file.alias}
                        {isRoot ? " · root table" : ""}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        </>
      )}
    </div>
  );
}
