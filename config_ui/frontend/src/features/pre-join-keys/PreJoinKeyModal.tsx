import { useEffect, useMemo, useState } from "react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ComboboxOption } from "@/lib/combobox";
import {
  applyPreJoinKeyRecipe,
  PRE_JOIN_KEY_RECIPES,
  type PreJoinKeyRecipeId,
} from "@/lib/preJoinKeys/recipes";
import { scopeTokensForPreJoinKey } from "@/lib/preJoinKeys/scope";
import {
  preJoinKeyVisualToAdvanced,
  setPreJoinKeyOperation,
} from "@/lib/preJoinKeys/visual";
import { upstreamAliasBeforeJoin } from "@/lib/preJoinKeys/labels";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import {
  getVisualOperationDef,
  VISUAL_OPERATIONS,
  type DerivationMode,
} from "@/types/derivations";
import {
  beforeJoinIndexForKeyIndex,
  createBlueprintPreJoinKey,
  toPreJoinKeyQualifiedRef,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";

type PreJoinKeyModalProps = {
  open: boolean;
  blueprint: Blueprint;
  sourceFiles: UploadedSourceFile[];
  keys: BlueprintPreJoinKey[];
  /** Index where a new key will be appended, or the existing key's index. */
  keyIndex: number;
  editingKey: BlueprintPreJoinKey | null;
  /** When set on open (create flow), apply this recipe starter. */
  initialRecipeId?: PreJoinKeyRecipeId | null;
  onClose: () => void;
  onSave: (key: BlueprintPreJoinKey) => void;
};

export function PreJoinKeyModal({
  open,
  blueprint,
  sourceFiles,
  keys,
  keyIndex,
  editingKey,
  initialRecipeId = null,
  onClose,
  onSave,
}: PreJoinKeyModalProps) {
  const [draft, setDraft] = useState<BlueprintPreJoinKey>(() =>
    createBlueprintPreJoinKey(),
  );

  const scopeTokens = useMemo(
    () =>
      scopeTokensForPreJoinKey(
        blueprint,
        sourceFiles,
        keys,
        keyIndex,
        editingKey?.id,
      ),
    [blueprint, editingKey?.id, keyIndex, keys, sourceFiles],
  );

  const preferredColumn = scopeTokens[0]?.value ?? "";

  useEffect(() => {
    if (!open) {
      return;
    }

    if (editingKey) {
      setDraft({ ...editingKey, args: [...editingKey.args] });
      return;
    }

    let next = createBlueprintPreJoinKey();
    if (initialRecipeId) {
      next = applyPreJoinKeyRecipe(next, initialRecipeId, preferredColumn);
      if (!next.outputName.trim()) {
        next = {
          ...next,
          outputName: "effective_venture_id",
        };
      }
    }
    setDraft(next);
  }, [editingKey, initialRecipeId, open, preferredColumn]);

  const upstreamAlias = useMemo(
    () =>
      upstreamAliasBeforeJoin(
        blueprint,
        beforeJoinIndexForKeyIndex(keyIndex),
      ),
    [blueprint, keyIndex],
  );

  const operationOptions = useMemo<ComboboxOption[]>(
    () =>
      VISUAL_OPERATIONS.map((operation) => ({
        value: operation.value,
        label: operation.label,
        keywords: operation.description,
      })),
    [],
  );

  const operationDef = getVisualOperationDef(draft.operation);

  const duplicateName = useMemo(() => {
    const name = draft.outputName.trim();
    if (!name) {
      return false;
    }
    return keys.some(
      (entry) =>
        entry.id !== draft.id &&
        entry.outputName.trim().toLowerCase() === name.toLowerCase(),
    );
  }, [draft.id, draft.outputName, keys]);

  const canSave =
    draft.outputName.trim().length > 0 &&
    !duplicateName &&
    (draft.mode === "advanced"
      ? draft.advancedExpression.trim().length > 0
      : draft.operation === "REGEXP_REPLACE"
        ? Boolean(
            draft.args[0]?.trim() &&
              draft.pattern.trim() &&
              draft.replacement.trim(),
          )
        : draft.operation !== "CASE_WHEN" &&
          operationDef.argLabels.every((_, index) =>
            Boolean(draft.args[index]?.trim()),
          ));

  const switchMode = (mode: DerivationMode) => {
    if (mode === draft.mode) {
      return;
    }

    if (mode === "advanced") {
      const serialized = preJoinKeyVisualToAdvanced(draft);
      setDraft((current) => ({
        ...current,
        mode,
        advancedExpression: serialized ?? current.advancedExpression,
      }));
      return;
    }

    const proceed = window.confirm(
      "Switching back to Visual Builder may overwrite your custom advanced query. Proceed?",
    );
    if (proceed) {
      setDraft((current) => ({ ...current, mode }));
    }
  };

  const applyRecipe = (recipeId: PreJoinKeyRecipeId) => {
    setDraft((current) =>
      applyPreJoinKeyRecipe(current, recipeId, preferredColumn),
    );
  };

  const insertToken = (token: string) => {
    setDraft((current) => ({
      ...current,
      mode: "advanced",
      advancedExpression: current.advancedExpression
        ? `${current.advancedExpression}${token}`
        : token,
    }));
  };

  const qualifiedPreview = draft.outputName.trim()
    ? toPreJoinKeyQualifiedRef(upstreamAlias, draft.outputName.trim())
    : null;

  return (
    <Modal
      open={open}
      title={editingKey ? "Edit pre-join key" : "Add pre-join key"}
      onClose={onClose}
      className="max-w-4xl"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="space-y-4">
          <label className="grid max-w-sm gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              Output name
            </span>
            <Input
              value={draft.outputName}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  outputName: event.target.value,
                }))
              }
              placeholder="effective_venture_id"
              aria-label="Pre-join key output name"
              autoComplete="off"
            />
            <span className="text-[var(--color-text-subtle)]">
              Reference as{" "}
              <code className="font-mono">
                {qualifiedPreview ?? `${upstreamAlias}.name`}
              </code>{" "}
              on Join ON (upstream only).
            </span>
            {duplicateName ? (
              <span className="text-[var(--color-error)]">
                Output name must be unique among pre-join keys.
              </span>
            ) : null}
          </label>

          <div className="flex gap-2">
            <Button
              type="button"
              variant={draft.mode === "visual" ? "default" : "secondary"}
              size="sm"
              onClick={() => switchMode("visual")}
            >
              Visual Builder
            </Button>
            <Button
              type="button"
              variant={draft.mode === "advanced" ? "default" : "secondary"}
              size="sm"
              onClick={() => switchMode("advanced")}
            >
              Advanced Query
            </Button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--color-text-muted)]">
              Recipes
            </p>
            <div className="flex flex-wrap gap-2">
              {PRE_JOIN_KEY_RECIPES.map((recipe) => (
                <Button
                  key={recipe.id}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => applyRecipe(recipe.id)}
                  title={recipe.description}
                >
                  {recipe.label}
                </Button>
              ))}
            </div>
          </div>

          {draft.mode === "visual" ? (
            <div className="space-y-3">
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-[var(--color-text-muted)]">
                  Operation
                </span>
                <SearchableCombobox
                  options={operationOptions}
                  value={draft.operation}
                  onValueChange={(value) =>
                    setDraft((current) =>
                      setPreJoinKeyOperation(
                        current,
                        value as BlueprintPreJoinKey["operation"],
                      ),
                    )
                  }
                  placeholder="Select operation"
                  emptyMessage="No operations"
                  aria-label="Pre-join key operation"
                />
                <span className="text-[var(--color-text-subtle)]">
                  {operationDef.description}
                </span>
              </label>

              {draft.operation === "CASE_WHEN" ? (
                <p className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3 py-2 text-xs text-[var(--color-text-muted)]">
                  CASE_WHEN is configured in Advanced Query mode. Use a recipe
                  for null/zero → default starters.
                </p>
              ) : null}

              {operationDef.argLabels.map((label, index) => (
                <label
                  key={`${draft.operation}-arg-${index}`}
                  className="grid gap-1 text-xs"
                >
                  <span className="font-medium text-[var(--color-text-muted)]">
                    {label}
                  </span>
                  <SearchableCombobox
                    options={scopeTokens}
                    value={draft.args[index] || null}
                    onValueChange={(value) =>
                      setDraft((current) => {
                        const args = [...current.args];
                        args[index] = value;
                        return { ...current, args };
                      })
                    }
                    placeholder="alias.column"
                    emptyMessage="No upstream columns"
                    aria-label={`${label} argument`}
                  />
                </label>
              ))}

              {operationDef.usesPatternFields ? (
                <>
                  <label className="grid gap-1 text-xs">
                    <span className="font-medium text-[var(--color-text-muted)]">
                      Pattern
                    </span>
                    <Input
                      value={draft.pattern}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          pattern: event.target.value,
                        }))
                      }
                      placeholder="[^0-9]"
                      aria-label="Regex pattern"
                    />
                  </label>
                  <label className="grid gap-1 text-xs">
                    <span className="font-medium text-[var(--color-text-muted)]">
                      Replacement
                    </span>
                    <Input
                      value={draft.replacement}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          replacement: event.target.value,
                        }))
                      }
                      placeholder=""
                      aria-label="Regex replacement"
                    />
                  </label>
                </>
              ) : null}
            </div>
          ) : (
            <label className="grid gap-1 text-xs">
              <span className="font-medium text-[var(--color-text-muted)]">
                Expression
              </span>
              <Textarea
                value={draft.advancedExpression}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    advancedExpression: event.target.value,
                  }))
                }
                placeholder={nullZeroPlaceholder(preferredColumn)}
                className="min-h-28 font-mono"
                aria-label="Advanced pre-join key expression"
              />
              <span className="text-[var(--color-text-subtle)]">
                Upstream columns only — joined-table columns are not in scope
                until after the merge.
              </span>
            </label>
          )}

          <div className="flex justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!canSave}
              onClick={() => onSave(draft)}
            >
              Save pre-join key
            </Button>
          </div>
        </div>

        <aside className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
            Upstream tokens
          </h3>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Click to insert into Advanced expression.
          </p>
          <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto font-mono text-xs text-[var(--color-text-muted)]">
            {scopeTokens.length === 0 ? (
              <li>Configure root source first.</li>
            ) : (
              scopeTokens.map((token) => (
                <li key={token.value}>
                  <button
                    type="button"
                    className="w-full truncate rounded px-1 py-0.5 text-left hover:bg-[var(--color-surface)] hover:text-[var(--color-accent)]"
                    onClick={() => insertToken(token.value)}
                    title={`Insert ${token.label}`}
                  >
                    {token.label}
                  </button>
                </li>
              ))
            )}
          </ul>
        </aside>
      </div>
    </Modal>
  );
}

function nullZeroPlaceholder(column: string): string {
  const col = column || "c.venture_id";
  return `CASE WHEN ${col}.isna() | (${col} == 0) THEN 1 ELSE ${col} END`;
}
