import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/utils";

export function BlueprintSidebar() {
  const {
    blueprints,
    activeBlueprintId,
    selectBlueprint,
    addBlueprint,
    cloneBlueprint,
    renameBlueprint,
    deleteBlueprint,
    moveBlueprintUp,
    moveBlueprintDown,
  } = useWorkspace();

  const canDelete = blueprints.length > 1;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingId]);

  function beginRename(id: string, label: string) {
    setEditingId(id);
    setDraftLabel(label);
  }

  function commitRename() {
    if (!editingId) {
      return;
    }
    renameBlueprint(editingId, draftLabel);
    setEditingId(null);
  }

  function cancelRename() {
    setEditingId(null);
  }

  return (
    <aside
      className="flex w-64 shrink-0 flex-col border-r border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
      aria-label="Blueprints"
    >
      <div className="border-b border-[var(--color-border-subtle)] px-3 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
          Blueprints
        </h2>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-2" aria-label="Blueprint list">
        {blueprints.map((blueprint, index) => {
          const isActive = blueprint.id === activeBlueprintId;
          const isFirst = index === 0;
          const isLast = index === blueprints.length - 1;
          const isEditing = editingId === blueprint.id;

          return (
            <div
              key={blueprint.id}
              className={cn(
                "group rounded-md border border-transparent",
                isActive &&
                  "border-[var(--color-accent-subtle)] bg-[var(--color-accent-subtle)]/40",
              )}
            >
              {isEditing ? (
                <div className="px-2 pt-2">
                  <Input
                    ref={renameInputRef}
                    value={draftLabel}
                    onChange={(event) => setDraftLabel(event.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        commitRename();
                      }
                      if (event.key === "Escape") {
                        event.preventDefault();
                        cancelRename();
                      }
                    }}
                    aria-label={`Rename ${blueprint.label}`}
                    className="h-8 text-sm"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => selectBlueprint(blueprint.id)}
                  onDoubleClick={(event) => {
                    event.preventDefault();
                    beginRename(blueprint.id, blueprint.label);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors",
                    isActive
                      ? "font-medium text-[var(--color-accent)]"
                      : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]",
                  )}
                  aria-current={isActive ? "true" : undefined}
                  title="Double-click to rename"
                >
                  <span
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      isActive
                        ? "bg-[var(--color-accent)]"
                        : "bg-[var(--color-border)]",
                    )}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {blueprint.label}
                  </span>
                  <span className="text-xs text-[var(--color-text-subtle)]">
                    #{blueprint.sequenceOrder}
                  </span>
                </button>
              )}

              <div className="flex items-center gap-0.5 px-2 pb-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => beginRename(blueprint.id, blueprint.label)}
                  aria-label={`Rename ${blueprint.label}`}
                  title="Rename"
                >
                  <Pencil className="size-3.5" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => moveBlueprintUp(blueprint.id)}
                  disabled={isFirst}
                  aria-label={`Move ${blueprint.label} up`}
                  title="Move up"
                >
                  <ChevronUp className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => moveBlueprintDown(blueprint.id)}
                  disabled={isLast}
                  aria-label={`Move ${blueprint.label} down`}
                  title="Move down"
                >
                  <ChevronDown className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => cloneBlueprint(blueprint.id)}
                  aria-label={`Clone ${blueprint.label}`}
                  title="Clone"
                >
                  <Copy className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
                  onClick={() => deleteBlueprint(blueprint.id)}
                  disabled={!canDelete}
                  aria-label={`Delete ${blueprint.label}`}
                  title={
                    canDelete ? "Delete" : "At least one blueprint required"
                  }
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[var(--color-border-subtle)] p-2">
        <Button
          type="button"
          variant="secondary"
          className="w-full justify-start"
          onClick={addBlueprint}
        >
          <Plus className="size-4" aria-hidden />
          Add blueprint
        </Button>
      </div>
    </aside>
  );
}
