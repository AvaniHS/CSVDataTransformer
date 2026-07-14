import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DerivationModal } from "@/features/derivations/DerivationModal";
import { useWorkspace } from "@/context/WorkspaceContext";
import { operationSummary } from "@/lib/derivations/visual";
import {
  blueprintScopeColumnOptions,
  derivationTokenOptions,
} from "@/lib/derivations/scope";
import { entityHasError } from "@/lib/validation/cascade";
import { cn } from "@/lib/utils";
import { toDerivationRef } from "@/types/derivations";
import type { BlueprintDerivation } from "@/types/derivations";

export function DerivationsSection() {
  const {
    activeBlueprint,
    sourceFiles,
    saveDerivation,
    deleteDerivation,
    activeBlueprintIssues,
  } = useWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDerivation, setEditingDerivation] =
    useState<BlueprintDerivation | null>(null);

  const columnTokens = useMemo(
    () => blueprintScopeColumnOptions(activeBlueprint, sourceFiles),
    [activeBlueprint, sourceFiles],
  );

  const derivationTokens = useMemo(
    () => derivationTokenOptions(activeBlueprint.derivations),
    [activeBlueprint.derivations],
  );

  const hasScope = columnTokens.length > 0;

  const openCreateModal = () => {
    setEditingDerivation(null);
    setModalOpen(true);
  };

  const openEditModal = (derivation: BlueprintDerivation) => {
    setEditingDerivation(derivation);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">
        Calculated fields run after joins and before mapping. Saved outputs
        register as <code className="font-mono">deriv.name</code> tokens for
        downstream pickers.
      </p>

      {!hasScope ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Configure a root source (and joins if needed) before adding
          derivations.
        </div>
      ) : (
        <>
          {activeBlueprint.derivations.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
              No derivations yet. Add one to create calculated columns.
            </div>
          ) : (
            <ol className="space-y-2">
              {activeBlueprint.derivations.map((derivation, index) => {
                const hasError = entityHasError(
                  activeBlueprintIssues,
                  derivation.id,
                );

                return (
                <li
                  key={derivation.id}
                  className={cn(
                    "flex flex-wrap items-center gap-3 rounded-md border px-4 py-3",
                    hasError
                      ? "border-[var(--color-error)]/40 bg-[var(--color-error-bg)]/60"
                      : "border-[var(--color-border-subtle)] bg-[var(--color-surface)]",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--color-text)]">
                      {index + 1}.{" "}
                      {derivation.variableName.trim()
                        ? toDerivationRef(derivation.variableName)
                        : "(unnamed)"}
                      {hasError ? " · needs fix" : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
                      {derivation.mode === "visual" ? "Visual" : "Advanced"} ·{" "}
                      {operationSummary(derivation)}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onClick={() => openEditModal(derivation)}
                      aria-label={`Edit ${derivation.variableName}`}
                      title="Edit derivation"
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
                      onClick={() => deleteDerivation(derivation.id)}
                      aria-label={`Delete ${derivation.variableName}`}
                      title="Delete derivation"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
                );
              })}
            </ol>
          )}

          <Button type="button" variant="secondary" onClick={openCreateModal}>
            <Plus className="size-4" aria-hidden />
            Add derivation
          </Button>
        </>
      )}

      <section className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-4">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
          Token pool
        </h4>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          Columns and derivations available to mapping and later derivations.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-[var(--color-text)]">
              Source columns
            </p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto font-mono text-xs text-[var(--color-text-muted)]">
              {columnTokens.length === 0 ? (
                <li>None</li>
              ) : (
                columnTokens.map((token) => (
                  <li key={token.value}>{token.label}</li>
                ))
              )}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--color-text)]">
              Derived outputs
            </p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto font-mono text-xs text-[var(--color-text-muted)]">
              {derivationTokens.length === 0 ? (
                <li>None yet</li>
              ) : (
                derivationTokens.map((token) => (
                  <li key={token.value}>{token.label}</li>
                ))
              )}
            </ul>
          </div>
        </div>
      </section>

      <DerivationModal
        open={modalOpen}
        blueprint={activeBlueprint}
        sourceFiles={sourceFiles}
        derivations={activeBlueprint.derivations}
        derivation={editingDerivation}
        onClose={() => {
          setModalOpen(false);
          setEditingDerivation(null);
        }}
        onSave={(derivation) => {
          saveDerivation(derivation);
          setModalOpen(false);
          setEditingDerivation(null);
        }}
      />
    </div>
  );
}
