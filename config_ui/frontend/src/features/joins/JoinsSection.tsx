import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { JoinModal } from "@/features/joins/JoinModal";
import { useWorkspace } from "@/context/WorkspaceContext";
import { resolveSourceFile } from "@/lib/joins/scope";
import { entityHasError } from "@/lib/validation/cascade";
import { cn } from "@/lib/utils";
import type { BlueprintJoin } from "@/types/joins";

export function JoinsSection() {
  const {
    activeBlueprint,
    sourceFiles,
    saveJoin,
    deleteJoin,
    activeBlueprintIssues,
  } = useWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingJoin, setEditingJoin] = useState<BlueprintJoin | null>(null);
  const [editingIndex, setEditingIndex] = useState(0);

  const hasRootSource = Boolean(
    activeBlueprint.sources.rootSourceFileId &&
      activeBlueprint.sources.rootAlias.trim(),
  );

  const availableSecondaryFiles = useMemo(() => {
    const rootId = activeBlueprint.sources.rootSourceFileId;
    const usedIds = new Set(
      activeBlueprint.joins.map((join) => join.sourceFileId),
    );
    return sourceFiles.filter(
      (file) => file.id !== rootId && !usedIds.has(file.id),
    );
  }, [
    activeBlueprint.joins,
    activeBlueprint.sources.rootSourceFileId,
    sourceFiles,
  ]);

  const openCreateModal = () => {
    setEditingJoin(null);
    setEditingIndex(activeBlueprint.joins.length);
    setModalOpen(true);
  };

  const openEditModal = (join: BlueprintJoin, index: number) => {
    setEditingJoin(join);
    setEditingIndex(index);
    setModalOpen(true);
  };

  const handleSave = (join: BlueprintJoin, joinIndex: number) => {
    saveJoin(join, joinIndex);
    setModalOpen(false);
    setEditingJoin(null);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">
        Joins are applied sequentially. Each join merges one secondary source
        into the working dataset using compound ON conditions.
      </p>

      {!hasRootSource ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
          Configure the root source in the Sources section before adding joins.
        </div>
      ) : (
        <>
          {activeBlueprint.joins.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center text-sm text-[var(--color-text-muted)]">
              No joins configured. Add a join when this blueprint uses two or
              more source files.
            </div>
          ) : (
            <ol className="space-y-2">
              {activeBlueprint.joins.map((join, index) => {
                const file = resolveSourceFile(sourceFiles, join.sourceFileId);
                const conditionCount = join.conditions.length;
                const hasError = entityHasError(activeBlueprintIssues, join.id);

                return (
                  <li
                    key={join.id}
                    className={cn(
                      "flex flex-wrap items-center gap-3 rounded-md border px-4 py-3",
                      hasError
                        ? "border-[var(--color-error)]/40 bg-[var(--color-error-bg)]/60"
                        : "border-[var(--color-border-subtle)] bg-[var(--color-surface)]",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--color-text)]">
                        Join {index + 1}: {join.joinType} ·{" "}
                        {file?.fileName ?? "Unknown file"}
                        {hasError ? " · needs fix" : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-subtle)]">
                        alias {join.alias || "—"} · {conditionCount} top-level
                        ON condition{conditionCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        onClick={() => openEditModal(join, index)}
                        aria-label={`Edit join ${index + 1}`}
                        title="Edit join"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
                        onClick={() => deleteJoin(join.id)}
                        aria-label={`Delete join ${index + 1}`}
                        title="Delete join"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <Button
            type="button"
            variant="secondary"
            onClick={openCreateModal}
            disabled={availableSecondaryFiles.length === 0 && !editingJoin}
          >
            <Plus className="size-4" aria-hidden />
            Add join
          </Button>
        </>
      )}

      <JoinModal
        open={modalOpen}
        blueprint={activeBlueprint}
        sourceFiles={sourceFiles}
        join={editingJoin}
        joinIndex={editingIndex}
        onClose={() => {
          setModalOpen(false);
          setEditingJoin(null);
        }}
        onSave={handleSave}
      />
    </div>
  );
}
