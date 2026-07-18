import type { ComboboxOption } from "@/lib/combobox";
import {
  columnOptionsForScopes,
  type AliasScope,
} from "@/lib/joins/scope";
import { rootAliasForPreJoinKeys } from "@/lib/preJoinKeys/labels";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import {
  toPreJoinKeyQualifiedRef,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";

/**
 * Upstream alias scopes for a pre-join key.
 * Engine evaluates all pre-join keys on the root frame before joins — root only.
 */
export function upstreamScopesForPreJoinKey(
  blueprint: Blueprint,
  _keyIndex?: number,
): AliasScope[] {
  const rootAlias = blueprint.sources.rootAlias.trim();
  const rootFileId = blueprint.sources.rootSourceFileId;
  if (!rootFileId || !rootAlias) {
    return [];
  }
  return [{ alias: rootAlias, sourceFileId: rootFileId }];
}

export function upstreamColumnOptionsForPreJoinKey(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
  keyIndex: number,
): ComboboxOption[] {
  return columnOptionsForScopes(
    upstreamScopesForPreJoinKey(blueprint, keyIndex),
    sourceFiles,
  );
}

export function priorPreJoinKeyTokenOptions(
  blueprint: Blueprint,
  keys: BlueprintPreJoinKey[],
  keyIndex: number,
  excludeId?: string,
): ComboboxOption[] {
  const alias = rootAliasForPreJoinKeys(blueprint);
  return keys
    .slice(0, Math.max(0, keyIndex))
    .filter((key) => key.id !== excludeId)
    .filter((key) => key.outputName.trim().length > 0)
    .map((key) => {
      const ref = toPreJoinKeyQualifiedRef(alias, key.outputName.trim());
      return {
        value: ref,
        label: ref,
        keywords: key.outputName,
      };
    });
}

/** Column tokens + earlier pre-join key outputs (root only). */
export function scopeTokensForPreJoinKey(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
  keys: BlueprintPreJoinKey[],
  keyIndex: number,
  excludeId?: string,
): ComboboxOption[] {
  return [
    ...upstreamColumnOptionsForPreJoinKey(blueprint, sourceFiles, keyIndex),
    ...priorPreJoinKeyTokenOptions(blueprint, keys, keyIndex, excludeId),
  ];
}
