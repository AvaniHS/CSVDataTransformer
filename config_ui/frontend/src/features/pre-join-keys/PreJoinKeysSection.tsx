import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { SearchableTokenList } from "@/components/SearchableTokenList";
import { Button } from "@/components/ui/button";
import { PreJoinKeyModal } from "@/features/pre-join-keys/PreJoinKeyModal";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  preJoinKeyPlacementLabel,
  rootAliasForPreJoinKeys,
} from "@/lib/preJoinKeys/labels";
import type { PreJoinKeyRecipeId } from "@/lib/preJoinKeys/recipes";
import { scopeTokensForPreJoinKey } from "@/lib/preJoinKeys/scope";
import { preJoinKeyOperationSummary } from "@/lib/preJoinKeys/visual";
import { cn } from "@/lib/utils";
import {
  toPreJoinKeyQualifiedRef,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";

type PreJoinKeysSectionProps = {
  pendingRecipeId?: PreJoinKeyRecipeId | null;
  onPendingRecipeConsumed?: () => void;
};

export function PreJoinKeysSection({
  pendingRecipeId = null,
  onPendingRecipeConsumed,
}: PreJoinKeysSectionProps = {}) {
  const {
    activeBlueprint,
    sourceFiles,
    savePreJoinKey,
    deletePreJoinKey,
  } = useWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<BlueprintPreJoinKey | null>(
    null,
  );
  const [editingIndex, setEditingIndex] = useState(0);
  const [activeRecipeId, setActiveRecipeId] =
    useState<PreJoinKeyRecipeId | null>(null);

  const hasRootSource = Boolean(
    activeBlueprint.sources.rootSourceFileId &&
      activeBlueprint.sources.rootAlias.trim(),
  );

  const tokenPreview = useMemo(() => {
    if (activeBlueprint.preJoinKeys.length === 0) {
      return scopeTokensForPreJoinKey(
        activeBlueprint,
        sourceFiles,
        [],
        0,
      );
    }
    return scopeTokensForPreJoinKey(
      activeBlueprint,
      sourceFiles,
      activeBlueprint.preJoinKeys,
      activeBlueprint.preJoinKeys.length,
    );
  }, [activeBlueprint, sourceFiles]);

  useEffect(() => {
    if (!pendingRecipeId || !hasRootSource) {
      return;
    }
    setEditingKey(null);
    setEditingIndex(activeBlueprint.preJoinKeys.length);
    setActiveRecipeId(pendingRecipeId);
    setModalOpen(true);
    onPendingRecipeConsumed?.();
  }, [
    activeBlueprint.preJoinKeys.length,
    hasRootSource,
    onPendingRecipeConsumed,
    pendingRecipeId,
  ]);

  const openCreateModal = () => {
    setEditingKey(null);
    setEditingIndex(activeBlueprint.preJoinKeys.length);
    setActiveRecipeId(null);
    setModalOpen(true);
  };

  const openEditModal = (key: BlueprintPreJoinKey, index: number) => {
    setEditingKey(key);
    setEditingIndex(index);
    setActiveRecipeId(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingKey(null);
    setActiveRecipeId(null);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">
        Pre-join keys are computed on the upstream working dataset{" "}
        <strong className="font-medium text-[var(--color-text)]">before</strong>{" "}
        each merge. Build CASE / COALESCE-style keys here (including null/zero →
        default), then use the output column in Join ON Match columns.
      </p>

      {!hasRootSource ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Configure the root source in Sources before adding pre-join keys.
        </div>
      ) : (
        <>
          {activeBlueprint.preJoinKeys.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
              No pre-join keys yet. Optional for single-source blueprints; add
              one when you need a derived join key (e.g. null/zero venture id →
              default).
            </div>
          ) : (
            <ol className="space-y-2">
              {activeBlueprint.preJoinKeys.map((key, index) => {
                const placementLabel = preJoinKeyPlacementLabel(
                  activeBlueprint,
                  index,
                );
                const upstreamAlias = rootAliasForPreJoinKeys(activeBlueprint);
                const qualifiedRef = key.outputName.trim()
                  ? toPreJoinKeyQualifiedRef(
                      upstreamAlias,
                      key.outputName.trim(),
                    )
                  : null;

                return (
                  <li
                    key={key.id}
                    className={cn(
                      "flex flex-wrap items-center gap-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3",
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 rounded-sm text-left hover:bg-[var(--color-surface-muted)]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
                      onClick={() => openEditModal(key, index)}
                    >
                      <p className="text-sm font-medium text-[var(--color-text)]">
                        {index + 1}.{" "}
                        {qualifiedRef ?? "(unnamed)"}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
                        {placementLabel} ·{" "}
                        {key.mode === "visual" ? "Visual" : "Advanced"} ·{" "}
                        {preJoinKeyOperationSummary(key)}
                      </p>
                    </button>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        onClick={() => openEditModal(key, index)}
                        aria-label={`Edit pre-join key ${index + 1}`}
                        title="Edit pre-join key"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
                        onClick={() => deletePreJoinKey(key.id)}
                        aria-label={`Delete pre-join key ${index + 1}`}
                        title="Delete pre-join key"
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
            Add pre-join key
          </Button>
        </>
      )}

      {hasRootSource ? (
        <SearchableTokenList
          tokens={tokenPreview}
          title="Upstream token pool"
          description="Columns available to the next pre-join key (joined-table columns appear only after that join)."
          emptyMessage="None"
          searchPlaceholder="Filter upstream tokens…"
          searchAriaLabel="Filter upstream token pool"
          className="p-4"
          listClassName="max-h-40"
        />
      ) : null}

      <PreJoinKeyModal
        open={modalOpen}
        blueprint={activeBlueprint}
        sourceFiles={sourceFiles}
        keys={activeBlueprint.preJoinKeys}
        keyIndex={editingIndex}
        editingKey={editingKey}
        initialRecipeId={activeRecipeId}
        onClose={closeModal}
        onSave={(saved) => {
          savePreJoinKey(saved);
          closeModal();
        }}
      />
    </div>
  );
}
