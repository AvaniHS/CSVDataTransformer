import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TargetColumn } from "@/types/target";

type TargetColumnListProps = {
  columns: TargetColumn[];
  onRename: (columnId: string, name: string) => void;
  onDelete: (columnId: string) => void;
};

export function TargetColumnList({
  columns,
  onRename,
  onDelete,
}: TargetColumnListProps) {
  if (columns.length === 0) {
    return null;
  }

  return (
    <div className="overflow-x-auto rounded-md border border-[var(--color-border-subtle)]">
      <table className="min-w-full border-collapse text-left text-sm">
        <thead className="bg-[var(--color-surface-muted)]">
          <tr>
            <th
              scope="col"
              className="border-b border-[var(--color-border-subtle)] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]"
            >
              Target column
            </th>
            <th
              scope="col"
              className="w-16 border-b border-[var(--color-border-subtle)] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]"
            >
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {columns.map((column) => (
            <tr
              key={column.id}
              className="border-b border-[var(--color-border-subtle)] last:border-b-0"
            >
              <td className="px-3 py-2">
                <Input
                  value={column.name}
                  onChange={(event) => onRename(column.id, event.target.value)}
                  aria-label={`Target column name ${column.name || "new"}`}
                  placeholder="column_name"
                  className="h-9"
                />
              </td>
              <td className="px-3 py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
                  onClick={() => onDelete(column.id)}
                  aria-label={`Delete column ${column.name || "new"}`}
                  title="Delete column"
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type TargetEmptyStateProps = {
  onAddColumn: () => void;
};

export function TargetEmptyState({ onAddColumn }: TargetEmptyStateProps) {
  return (
    <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 text-center">
      <p className="text-sm text-[var(--color-text-muted)]">
        No target columns defined. Click &ldquo;Add Column&rdquo; or upload a
        target CSV template to begin mapping.
      </p>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={onAddColumn}
      >
        <Plus className="size-4" aria-hidden />
        Add Column
      </Button>
    </div>
  );
}
