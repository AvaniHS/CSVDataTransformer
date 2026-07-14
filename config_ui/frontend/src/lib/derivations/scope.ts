import type { Blueprint } from "@/lib/blueprints";
import type { ComboboxOption } from "@/lib/combobox";
import { columnOptionsForScopes } from "@/lib/joins/scope";
import type { AliasScope } from "@/lib/joins/scope";
import type { UploadedSourceFile } from "@/types/files";
import {
  toDerivationRef,
  type BlueprintDerivation,
} from "@/types/derivations";

export function blueprintAliasScopes(blueprint: Blueprint): AliasScope[] {
  const scopes: AliasScope[] = [];
  const rootAlias = blueprint.sources.rootAlias.trim();
  const rootFileId = blueprint.sources.rootSourceFileId;

  if (rootFileId && rootAlias) {
    scopes.push({ alias: rootAlias, sourceFileId: rootFileId });
  }

  for (const join of blueprint.joins) {
    if (join.sourceFileId && join.alias.trim()) {
      scopes.push({
        alias: join.alias.trim(),
        sourceFileId: join.sourceFileId,
      });
    }
  }

  return scopes;
}

export function blueprintScopeColumnOptions(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
): ComboboxOption[] {
  return columnOptionsForScopes(blueprintAliasScopes(blueprint), sourceFiles);
}

export function derivationTokenOptions(
  derivations: BlueprintDerivation[],
  excludeId?: string,
): ComboboxOption[] {
  return derivations
    .filter((derivation) => derivation.id !== excludeId)
    .filter((derivation) => derivation.variableName.trim().length > 0)
    .map((derivation) => {
      const ref = toDerivationRef(derivation.variableName.trim());
      return {
        value: ref,
        label: ref,
        keywords: derivation.variableName,
      };
    });
}

export function scopeTokensForDerivation(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
  derivations: BlueprintDerivation[],
  derivationId?: string,
): ComboboxOption[] {
  const currentIndex = derivations.findIndex(
    (derivation) => derivation.id === derivationId,
  );
  const priorDerivations =
    currentIndex >= 0 ? derivations.slice(0, currentIndex) : derivations;

  return [
    ...blueprintScopeColumnOptions(blueprint, sourceFiles),
    ...derivationTokenOptions(priorDerivations, derivationId),
  ];
}