import type { ComboboxOption } from "@/lib/combobox";
import {
  columnOptionsForScopes,
  upstreamScopesForJoin,
  type AliasScope,
} from "@/lib/joins/scope";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import {
  beforeJoinIndexForKeyIndex,
  toPreJoinKeyQualifiedRef,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";

/**
 * Upstream alias scopes for a pre-join key at `keyIndex`.
 * Includes root + joins before this key's slot — never the table being joined next.
 */
export function upstreamScopesForPreJoinKey(
  blueprint: Blueprint,
  keyIndex: number,
): AliasScope[] {
  const beforeJoinIndex = Math.min(
    beforeJoinIndexForKeyIndex(keyIndex),
    blueprint.joins.length,
  );
  return upstreamScopesForJoin(blueprint, beforeJoinIndex);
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
  return keys
    .slice(0, Math.max(0, keyIndex))
    .filter((key) => key.id !== excludeId)
    .filter((key) => key.outputName.trim().length > 0)
    .map((key, index) => {
      const scopes = upstreamScopesForPreJoinKey(blueprint, index);
      const alias =
        scopes[scopes.length - 1]?.alias ??
        (blueprint.sources.rootAlias.trim() || "root");
      const ref = toPreJoinKeyQualifiedRef(alias, key.outputName.trim());
      return {
        value: ref,
        label: ref,
        keywords: key.outputName,
      };
    });
}

/** Column tokens + earlier pre-join key outputs (upstream only). */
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
