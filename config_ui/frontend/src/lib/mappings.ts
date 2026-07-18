import type { Blueprint } from "@/lib/blueprints";
import type { ComboboxOption } from "@/lib/combobox";
import {
  blueprintAliasScopes,
  blueprintScopeColumnOptions,
  derivationTokenOptions,
} from "@/lib/derivations/scope";
import type { UploadedSourceFile } from "@/types/files";
import type { InferredColumnType } from "@/types/files";
import {
  isValidDerivedMappingRef,
  normalizeDerivedMappingRef,
} from "@/types/derivations";
import type { BlueprintMapping, MappingCastUi } from "@/types/mappings";
import {
  createBlueprintMapping,
  type MappingValueSource,
} from "@/types/mappings";

export function updateBlueprintMappings(
  blueprints: Blueprint[],
  blueprintId: string,
  updater: (mappings: BlueprintMapping[]) => BlueprintMapping[],
): Blueprint[] {
  return blueprints.map((blueprint) =>
    blueprint.id === blueprintId
      ? { ...blueprint, mappings: updater(blueprint.mappings) }
      : blueprint,
  );
}

export function mappingsFromTargetColumns(
  existing: BlueprintMapping[],
  targetColumnNames: string[],
): BlueprintMapping[] {
  const existingNames = new Set(
    existing.map((row) => row.targetColumn.trim().toLowerCase()),
  );
  const additions = targetColumnNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .filter((name) => !existingNames.has(name.toLowerCase()))
    .map((name) => createBlueprintMapping(name));

  return [...existing, ...additions];
}

export function inferCastFromInferredType(
  inferred: InferredColumnType | undefined,
): MappingCastUi {
  switch (inferred) {
    case "number":
      return "int";
    case "boolean":
      return "bool";
    case "date":
    case "string":
    default:
      return "str";
  }
}

export function castForDirectColumn(
  qualifiedColumn: string,
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
): MappingCastUi {
  for (const scope of blueprintAliasScopes(blueprint)) {
    const prefix = `${scope.alias}.`;
    if (!qualifiedColumn.startsWith(prefix)) {
      continue;
    }
    const columnName = qualifiedColumn.slice(prefix.length);
    const file = sourceFiles.find((entry) => entry.id === scope.sourceFileId);
    const column = file?.columns.find((entry) => entry.name === columnName);
    return inferCastFromInferredType(column?.inferredType);
  }

  return "str";
}

export function mappingHasError(
  mapping: BlueprintMapping,
  columnOptions: ComboboxOption[],
  derivationOptions: ComboboxOption[],
): boolean {
  if (!mapping.targetColumn.trim()) {
    return true;
  }

  if (mapping.sourceType === "DIRECT") {
    if (!mapping.sourceValue.trim()) {
      return true;
    }
    return !columnOptions.some((option) => option.value === mapping.sourceValue);
  }

  if (mapping.sourceType === "DERIVED") {
    if (!mapping.sourceValue.trim()) {
      return true;
    }
    const normalized = normalizeDerivedMappingRef(mapping.sourceValue);
    if (!normalized || !isValidDerivedMappingRef(normalized)) {
      return true;
    }
    return !derivationOptions.some((option) => option.value === normalized);
  }

  // CONSTANT and EXPRESSION: non-blank value only (no pool membership).
  return !mapping.sourceValue.trim();
}

export function mappingValueOptions(
  sourceType: MappingValueSource,
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
): ComboboxOption[] {
  if (sourceType === "DIRECT") {
    return blueprintScopeColumnOptions(blueprint, sourceFiles);
  }
  if (sourceType === "DERIVED") {
    return derivationTokenOptions(blueprint.derivations);
  }
  return [];
}
