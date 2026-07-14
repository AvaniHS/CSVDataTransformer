import { useEffect, useMemo, useState } from "react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ComboboxOption } from "@/lib/combobox";
import { scopeTokensForDerivation } from "@/lib/derivations/scope";
import {
  setOperation,
  visualToAdvancedExpression,
} from "@/lib/derivations/visual";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import {
  createBlueprintDerivation,
  getVisualOperationDef,
  VISUAL_OPERATIONS,
  type BlueprintDerivation,
  type DerivationMode,
} from "@/types/derivations";

type DerivationModalProps = {
  open: boolean;
  blueprint: Blueprint;
  sourceFiles: UploadedSourceFile[];
  derivations: BlueprintDerivation[];
  derivation: BlueprintDerivation | null;
  onClose: () => void;
  onSave: (derivation: BlueprintDerivation) => void;
};

export function DerivationModal({
  open,
  blueprint,
  sourceFiles,
  derivations,
  derivation,
  onClose,
  onSave,
}: DerivationModalProps) {
  const [draft, setDraft] = useState<BlueprintDerivation>(() =>
    createBlueprintDerivation(),
  );

  useEffect(() => {
    if (open) {
      setDraft(
        derivation
          ? { ...derivation, args: [...derivation.args] }
          : createBlueprintDerivation(),
      );
    }
  }, [derivation, open]);

  const scopeTokens = useMemo(
    () =>
      scopeTokensForDerivation(
        blueprint,
        sourceFiles,
        derivations,
        draft.id,
      ),
    [blueprint, derivations, draft.id, sourceFiles],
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
    const name = draft.variableName.trim();
    if (!name) {
      return false;
    }
    return derivations.some(
      (entry) =>
        entry.id !== draft.id &&
        entry.variableName.trim().toLowerCase() === name.toLowerCase(),
    );
  }, [derivations, draft.id, draft.variableName]);

  const canSave =
    draft.variableName.trim().length > 0 &&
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
      const serialized = visualToAdvancedExpression(draft);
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

  return (
    <Modal
      open={open}
      title={derivation ? "Edit derivation" : "Add derivation"}
      onClose={onClose}
      className="max-w-4xl"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="space-y-4">
          <label className="grid max-w-sm gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              Output variable name
            </span>
            <Input
              value={draft.variableName}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  variableName: event.target.value,
                }))
              }
              placeholder="line_amount"
              aria-label="Derivation variable name"
              autoComplete="off"
            />
            <span className="text-[var(--color-text-subtle)]">
              Registers as{" "}
              <code className="font-mono">
                deriv.{draft.variableName.trim() || "name"}
              </code>
            </span>
            {duplicateName ? (
              <span className="text-[var(--color-error)]">
                Variable name must be unique within this blueprint.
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
                      setOperation(
                        current,
                        value as BlueprintDerivation["operation"],
                      ),
                    )
                  }
                  placeholder="Select operation"
                  emptyMessage="No operations"
                  aria-label="Derivation operation"
                />
                <span className="text-[var(--color-text-subtle)]">
                  {operationDef.description}
                </span>
              </label>

              {draft.operation === "CASE_WHEN" ? (
                <p className="rounded-md border border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]">
                  CASE_WHEN is configured in Advanced Query mode.
                </p>
              ) : null}

              {operationDef.argLabels.map((label, index) => (
                <label key={`${draft.operation}-arg-${index}`} className="grid gap-1 text-xs">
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
                    emptyMessage="No tokens in scope"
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
                placeholder="emp.qty * emp.unit_price"
                className="font-mono"
                aria-label="Advanced derivation expression"
              />
              <span className="text-[var(--color-text-subtle)]">
                Pandas-style expression using qualified columns and deriv tokens.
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
              Save derivation
            </Button>
          </div>
        </div>

        <aside className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
            Valid tokens
          </h3>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Reference these in arguments or advanced expressions.
          </p>
          <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto font-mono text-xs text-[var(--color-text-muted)]">
            {scopeTokens.length === 0 ? (
              <li>No tokens in scope yet.</li>
            ) : (
              scopeTokens.map((token) => (
                <li key={token.value} className="truncate">
                  {token.label}
                </li>
              ))
            )}
          </ul>
        </aside>
      </div>
    </Modal>
  );
}
