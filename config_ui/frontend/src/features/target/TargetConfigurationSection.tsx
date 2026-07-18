import { useMemo, useRef, useState } from "react";
import { FileDown, Plus } from "lucide-react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSessionFilesUi } from "@/context/SessionFilesUiContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  TargetColumnList,
  TargetEmptyState,
} from "@/features/target/TargetColumnList";
import type { ComboboxOption } from "@/lib/combobox";

export function TargetConfigurationSection() {
  const {
    activeBlueprint,
    targetFiles,
    updateTargetFileName,
    addTargetColumn,
    updateTargetColumn,
    deleteTargetColumn,
    loadTargetFromTemplate,
  } = useWorkspace();
  const { openManageFiles } = useSessionFilesUi();
  const manageLinkRef = useRef<HTMLButtonElement>(null);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );

  const templateOptions = useMemo<ComboboxOption[]>(
    () =>
      targetFiles.map((file) => ({
        value: file.id,
        label: file.fileName,
        keywords: file.columns.map((column) => column.name).join(" "),
      })),
    [targetFiles],
  );

  const hasColumns = activeBlueprint.target.columns.length > 0;
  const hasTargetFiles = targetFiles.length > 0;

  function openTargetsManage() {
    openManageFiles("targets", manageLinkRef.current);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <label className="grid max-w-md min-w-0 flex-1 gap-1 text-xs">
          <span className="font-medium text-[var(--color-text-muted)]">
            Output file name
          </span>
          <Input
            value={activeBlueprint.target.fileName}
            onChange={(event) => updateTargetFileName(event.target.value)}
            placeholder="employees_export.csv"
            aria-label="Output file name"
            autoComplete="off"
          />
          <span className="text-[var(--color-text-subtle)]">
            Maps to <code className="font-mono">target.file_name</code>
          </span>
        </label>
        <Button
          ref={manageLinkRef}
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={openTargetsManage}
          title="Open Manage files on the Targets tab"
        >
          {hasTargetFiles ? "Upload more…" : "Manage files"}
        </Button>
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
          Target schema
        </h4>
        <p className="text-xs text-[var(--color-text-muted)]">
          Define columns manually, load from an uploaded target template, or
          combine both — rename, delete, or add columns after loading.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3 sm:flex-row sm:items-end">
        <label className="grid min-w-0 flex-1 gap-1 text-xs">
          <span className="font-medium text-[var(--color-text-muted)]">
            Load from template
          </span>
          <SearchableCombobox
            options={templateOptions}
            value={selectedTemplateId}
            onValueChange={setSelectedTemplateId}
            placeholder="Select uploaded target CSV…"
            emptyMessage={
              hasTargetFiles
                ? "No matches"
                : "Upload a target CSV in Session files first"
            }
            disabled={!hasTargetFiles}
            aria-label="Target CSV template"
          />
        </label>
        {hasTargetFiles ? (
          <Button
            type="button"
            variant="secondary"
            disabled={!selectedTemplateId}
            onClick={() => {
              if (selectedTemplateId) {
                loadTargetFromTemplate(selectedTemplateId);
              }
            }}
          >
            <FileDown className="size-4" aria-hidden />
            Load template
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={(event) =>
              openManageFiles("targets", event.currentTarget)
            }
          >
            Upload templates
          </Button>
        )}
      </div>

      {hasColumns ? (
        <>
          <TargetColumnList
            columns={activeBlueprint.target.columns}
            onRename={updateTargetColumn}
            onDelete={deleteTargetColumn}
          />
          <Button type="button" variant="secondary" size="sm" onClick={addTargetColumn}>
            <Plus className="size-4" aria-hidden />
            Add Column
          </Button>
        </>
      ) : (
        <TargetEmptyState onAddColumn={addTargetColumn} />
      )}
    </div>
  );
}
