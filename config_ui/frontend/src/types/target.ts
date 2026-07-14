/** Per-blueprint target schema — maps to engine `target` + mapping rows (§5.3.1). */

export type TargetColumn = {
  id: string;
  name: string;
};

export type BlueprintTargetConfig = {
  /** Engine `target.file_name`. */
  fileName: string;
  columns: TargetColumn[];
};

export function defaultBlueprintTargetConfig(): BlueprintTargetConfig {
  return {
    fileName: "",
    columns: [],
  };
}

export function createTargetColumn(name = ""): TargetColumn {
  return {
    id: crypto.randomUUID(),
    name,
  };
}

export function cloneTargetConfig(
  source: BlueprintTargetConfig,
): BlueprintTargetConfig {
  return {
    fileName: source.fileName,
    columns: source.columns.map((column) => ({
      id: crypto.randomUUID(),
      name: column.name,
    })),
  };
}

export function targetColumnsFromHeaders(headers: string[]): TargetColumn[] {
  return headers.map((name) => createTargetColumn(name));
}

export function uniqueTargetColumnName(
  existingNames: ReadonlySet<string>,
  baseName = "column",
): string {
  let candidate = baseName;
  let suffix = 2;
  while (existingNames.has(candidate.toLowerCase())) {
    candidate = `${baseName}_${suffix}`;
    suffix += 1;
  }
  return candidate;
}
