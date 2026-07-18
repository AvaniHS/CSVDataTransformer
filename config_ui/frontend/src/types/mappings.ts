/** Per-blueprint mapping rows — maps to engine `mappings[]` (§5.3.8). */

export type MappingValueSource =
  | "DIRECT"
  | "DERIVED"
  | "CONSTANT"
  | "EXPRESSION";

/** UI cast shorthand — adapter maps to engine dtypes on export. */
export type MappingCastUi = "str" | "int" | "float" | "bool";

export type BlueprintMapping = {
  id: string;
  targetColumn: string;
  /**
   * UI value source.
   * - CONSTANT → engine EXPRESSION quoted literal on export
   * - EXPRESSION → engine EXPRESSION formula as-is (step 62)
   */
  sourceType: MappingValueSource;
  sourceValue: string;
  castTo: MappingCastUi;
  isNullable: boolean;
  defaultValue: string;
};

export const MAPPING_VALUE_SOURCE_OPTIONS = [
  { value: "DIRECT", label: "Source column" },
  { value: "DERIVED", label: "Derived column" },
  { value: "CONSTANT", label: "Hard-coded value" },
  { value: "EXPRESSION", label: "Expression (advanced)" },
] as const;

export const MAPPING_CAST_OPTIONS = [
  { value: "str", label: "str" },
  { value: "int", label: "int" },
  { value: "float", label: "float" },
  { value: "bool", label: "bool" },
] as const;

export function createBlueprintMapping(
  targetColumn = "",
): BlueprintMapping {
  return {
    id: crypto.randomUUID(),
    targetColumn,
    sourceType: "DIRECT",
    sourceValue: "",
    castTo: "str",
    isNullable: true,
    defaultValue: "",
  };
}

export function cloneMappings(
  mappings: BlueprintMapping[],
): BlueprintMapping[] {
  return mappings.map((mapping) => ({
    ...mapping,
    id: crypto.randomUUID(),
  }));
}

export function withValueSource(
  mapping: BlueprintMapping,
  sourceType: MappingValueSource,
): BlueprintMapping {
  return {
    ...mapping,
    sourceType,
    sourceValue: "",
    defaultValue: sourceType === "CONSTANT" ? "" : mapping.defaultValue,
  };
}
