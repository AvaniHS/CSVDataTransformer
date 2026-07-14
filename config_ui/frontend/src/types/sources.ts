/** Per-blueprint source selection — maps to engine `sources` (§5.3.2). */

export type BlueprintSourcesConfig = {
  /** Session upload id for `sources.root_table.file_name`. */
  rootSourceFileId: string | null;
  /** Blueprint-scoped alias for `sources.root_table.alias`. */
  rootAlias: string;
  /** Uploaded source files used by this blueprint (use case C). */
  includedSourceFileIds: string[];
};

export function defaultBlueprintSourcesConfig(): BlueprintSourcesConfig {
  return {
    rootSourceFileId: null,
    rootAlias: "",
    includedSourceFileIds: [],
  };
}

export function cloneSourcesConfig(
  source: BlueprintSourcesConfig,
): BlueprintSourcesConfig {
  return {
    rootSourceFileId: source.rootSourceFileId,
    rootAlias: source.rootAlias,
    includedSourceFileIds: [...source.includedSourceFileIds],
  };
}

export function withRootSourceFile(
  sources: BlueprintSourcesConfig,
  fileId: string,
  defaultAlias: string,
): BlueprintSourcesConfig {
  const included = new Set(sources.includedSourceFileIds);
  included.add(fileId);

  return {
    rootSourceFileId: fileId,
    rootAlias: defaultAlias,
    includedSourceFileIds: [...included],
  };
}

export function withSourceIncluded(
  sources: BlueprintSourcesConfig,
  fileId: string,
  included: boolean,
): BlueprintSourcesConfig {
  if (fileId === sources.rootSourceFileId && !included) {
    return sources;
  }

  const nextIncluded = new Set(sources.includedSourceFileIds);
  if (included) {
    nextIncluded.add(fileId);
  } else {
    nextIncluded.delete(fileId);
  }

  return {
    ...sources,
    includedSourceFileIds: [...nextIncluded],
  };
}
