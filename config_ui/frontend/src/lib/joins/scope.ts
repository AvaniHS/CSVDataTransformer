import type { Blueprint } from "@/lib/blueprints";
import type { ComboboxOption } from "@/lib/combobox";
import { qualifiedColumnOptions } from "@/lib/filters/options";
import type { UploadedSourceFile } from "@/types/files";
import type { BlueprintJoin } from "@/types/joins";

export type AliasScope = {
  alias: string;
  sourceFileId: string;
};

export function resolveSourceFile(
  sourceFiles: UploadedSourceFile[],
  sourceFileId: string,
): UploadedSourceFile | null {
  return sourceFiles.find((file) => file.id === sourceFileId) ?? null;
}

export function upstreamScopesForJoin(
  blueprint: Blueprint,
  joinIndex: number,
): AliasScope[] {
  const scopes: AliasScope[] = [];
  const rootAlias = blueprint.sources.rootAlias.trim();
  const rootFileId = blueprint.sources.rootSourceFileId;

  if (rootFileId && rootAlias) {
    scopes.push({ alias: rootAlias, sourceFileId: rootFileId });
  }

  for (let index = 0; index < joinIndex; index += 1) {
    const join = blueprint.joins[index];
    if (join.sourceFileId && join.alias.trim()) {
      scopes.push({
        alias: join.alias.trim(),
        sourceFileId: join.sourceFileId,
      });
    }
  }

  return scopes;
}

export function joinScope(join: BlueprintJoin): AliasScope | null {
  if (!join.sourceFileId || !join.alias.trim()) {
    return null;
  }
  return {
    alias: join.alias.trim(),
    sourceFileId: join.sourceFileId,
  };
}

export function columnOptionsForScopes(
  scopes: AliasScope[],
  sourceFiles: UploadedSourceFile[],
): ComboboxOption[] {
  const options: ComboboxOption[] = [];

  for (const scope of scopes) {
    const file = resolveSourceFile(sourceFiles, scope.sourceFileId);
    if (!file) {
      continue;
    }
    options.push(...qualifiedColumnOptions(scope.alias, file.columns));
  }

  return options;
}

export function usedAliasesInBlueprint(blueprint: Blueprint): Set<string> {
  const aliases = new Set<string>();
  const rootAlias = blueprint.sources.rootAlias.trim();
  if (rootAlias) {
    aliases.add(rootAlias);
  }
  for (const join of blueprint.joins) {
    const alias = join.alias.trim();
    if (alias) {
      aliases.add(alias);
    }
  }
  return aliases;
}

export function joinIndexById(
  blueprint: Blueprint,
  joinId: string,
): number {
  return blueprint.joins.findIndex((join) => join.id === joinId);
}
