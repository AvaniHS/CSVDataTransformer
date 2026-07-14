import { useMemo, useState } from "react";
import { FileDown, Plus } from "lucide-react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

  return (
    <div className="space-y-4">
      <label className="grid max-w-md gap-1 text-xs">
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
              targetFiles.length === 0
                ? "Upload a target CSV in Session files first"
                : "No matches"
            }
            disabled={targetFiles.length === 0}
            aria-label="Target CSV template"
          />
        </label>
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
