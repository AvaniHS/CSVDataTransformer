import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/context/WorkspaceContext";
import type { ComboboxOption } from "@/lib/combobox";
import {
  blueprintScopeColumnOptions,
  derivationTokenOptions,
} from "@/lib/derivations/scope";
import { castForDirectColumn, mappingHasError } from "@/lib/mappings";
import { cn } from "@/lib/utils";
import {
  MAPPING_CAST_OPTIONS,
  MAPPING_VALUE_SOURCE_OPTIONS,
  type BlueprintMapping,
  type MappingCastUi,
  type MappingValueSource,
} from "@/types/mappings";

const compactControl = "h-8 text-xs";

export function MappingGridSection() {
  const {
    activeBlueprint,
    sourceFiles,
    addMappingRow,
    updateMapping,
    deleteMapping,
    fillMappingsFromTarget,
  } = useWorkspace();

  const columnOptions = useMemo(
    () => blueprintScopeColumnOptions(activeBlueprint, sourceFiles),
    [activeBlueprint, sourceFiles],
  );

  const derivationOptions = useMemo(
    () => derivationTokenOptions(activeBlueprint.derivations),
    [activeBlueprint.derivations],
  );

  const valueSourceOptions = useMemo<ComboboxOption[]>(
    () => MAPPING_VALUE_SOURCE_OPTIONS.map((option) => ({ ...option })),
    [],
  );

  const castOptions = useMemo<ComboboxOption[]>(
    () => MAPPING_CAST_OPTIONS.map((option) => ({ ...option })),
    [],
  );

  const hasRows = activeBlueprint.mappings.length > 0;
  const hasTargetColumns = activeBlueprint.target.columns.some(
    (column) => column.name.trim().length > 0,
  );

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--color-text-muted)]">
        Each row maps one target column from a source column, a derivation, or a
        hard-coded constant.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={addMappingRow}>
          <Plus className="size-4" aria-hidden />
          Add row
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={fillMappingsFromTarget}
          disabled={!hasTargetColumns}
          title={
            hasTargetColumns
              ? "Create mapping rows for target columns that are not yet mapped"
              : "Define target columns first"
          }
        >
          Fill from target columns
        </Button>
      </div>

      {!hasRows ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          No mappings yet. Add a row or fill from target columns to begin.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[var(--color-border-subtle)]">
          <table className="min-w-[64rem] w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[var(--color-surface-muted)]">
              <tr>
                {[
                  "Target column",
                  "Value source",
                  "Value",
                  "Cast to",
                  "Nullable",
                  "Default if null",
                  "",
                ].map((heading) => (
                  <th
                    key={heading || "actions"}
                    scope="col"
                    className="whitespace-nowrap border-b border-[var(--color-border-subtle)] px-2 py-2 font-semibold text-[var(--color-text-subtle)]"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeBlueprint.mappings.map((mapping) => (
                <MappingRow
                  key={mapping.id}
                  mapping={mapping}
                  columnOptions={columnOptions}
                  derivationOptions={derivationOptions}
                  valueSourceOptions={valueSourceOptions}
                  castOptions={castOptions}
                  onChange={(patch) => updateMapping(mapping.id, patch)}
                  onDelete={() => deleteMapping(mapping.id)}
                  onDirectColumnSelect={(value) => {
                    updateMapping(mapping.id, {
                      sourceValue: value,
                      castTo: castForDirectColumn(
                        value,
                        activeBlueprint,
                        sourceFiles,
                      ),
                    });
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type MappingRowProps = {
  mapping: BlueprintMapping;
  columnOptions: ComboboxOption[];
  derivationOptions: ComboboxOption[];
  valueSourceOptions: ComboboxOption[];
  castOptions: ComboboxOption[];
  onChange: (patch: Partial<BlueprintMapping>) => void;
  onDelete: () => void;
  onDirectColumnSelect: (value: string) => void;
};

function MappingRow({
  mapping,
  columnOptions,
  derivationOptions,
  valueSourceOptions,
  castOptions,
  onChange,
  onDelete,
  onDirectColumnSelect,
}: MappingRowProps) {
  const hasError = mappingHasError(mapping, columnOptions, derivationOptions);
  const showDefault = mapping.sourceType !== "CONSTANT";

  return (
    <tr
      className={cn(
        "border-b border-[var(--color-border-subtle)] last:border-b-0",
        hasError && "bg-[var(--color-error-bg)]/60",
      )}
    >
      <td className="px-2 py-1 align-middle">
        <Input
          value={mapping.targetColumn}
          onChange={(event) => onChange({ targetColumn: event.target.value })}
          placeholder="target_column"
          aria-label="Target column"
          className={compactControl}
        />
      </td>

      <td className="min-w-[10rem] px-2 py-1 align-middle">
        <SearchableCombobox
          options={valueSourceOptions}
          value={mapping.sourceType}
          onValueChange={(value) =>
            onChange({
              sourceType: value as MappingValueSource,
              sourceValue: "",
              defaultValue:
                value === "CONSTANT" ? "" : mapping.defaultValue,
            })
          }
          placeholder="Value source"
          emptyMessage="No sources"
          aria-label="Value source"
        />
      </td>

      <td className="min-w-[12rem] px-2 py-1 align-middle">
        {mapping.sourceType === "CONSTANT" ? (
          <Input
            value={mapping.sourceValue}
            onChange={(event) => onChange({ sourceValue: event.target.value })}
            placeholder="USA"
            aria-label="Constant value"
            className={compactControl}
          />
        ) : (
          <SearchableCombobox
            options={
              mapping.sourceType === "DIRECT"
                ? columnOptions
                : derivationOptions
            }
            value={mapping.sourceValue || null}
            onValueChange={(value) => {
              if (mapping.sourceType === "DIRECT") {
                onDirectColumnSelect(value);
              } else {
                onChange({ sourceValue: value });
              }
            }}
            placeholder={
              mapping.sourceType === "DIRECT" ? "alias.column" : "deriv.name"
            }
            emptyMessage={
              mapping.sourceType === "DIRECT"
                ? "No source columns"
                : "No derivations"
            }
            aria-label="Mapping value"
          />
        )}
      </td>

      <td className="min-w-[7rem] px-2 py-1 align-middle">
        <SearchableCombobox
          options={castOptions}
          value={mapping.castTo}
          onValueChange={(value) =>
            onChange({ castTo: value as MappingCastUi })
          }
          placeholder="cast"
          emptyMessage="No types"
          aria-label="Cast to"
        />
      </td>

      <td className="px-2 py-1 align-middle">
        <input
          type="checkbox"
          checked={mapping.isNullable}
          onChange={(event) => onChange({ isNullable: event.target.checked })}
          aria-label="Nullable"
          className="size-4 rounded border-[var(--color-border)]"
        />
      </td>

      <td className="min-w-[8rem] px-2 py-1 align-middle">
        {showDefault ? (
          <Input
            value={mapping.defaultValue}
            onChange={(event) => onChange({ defaultValue: event.target.value })}
            placeholder="optional"
            aria-label="Default if null"
            className={compactControl}
          />
        ) : (
          <span className="text-[var(--color-text-subtle)]">—</span>
        )}
      </td>

      <td className="px-2 py-1 align-middle">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
          onClick={onDelete}
          aria-label={`Delete mapping ${mapping.targetColumn || "row"}`}
          title="Delete row"
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </td>
    </tr>
  );
}
