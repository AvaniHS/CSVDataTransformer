import { Plus, Trash2 } from "lucide-react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Button } from "@/components/ui/button";
import type { ComboboxOption } from "@/lib/combobox";
import {
  createJoinKeyPair,
  type JoinKeyPair,
} from "@/lib/joins/conditions";

type JoinKeyPairsEditorProps = {
  pairs: JoinKeyPair[];
  onChange: (pairs: JoinKeyPair[]) => void;
  leftColumnOptions: ComboboxOption[];
  rightColumnOptions: ComboboxOption[];
};

export function JoinKeyPairsEditor({
  pairs,
  onChange,
  leftColumnOptions,
  rightColumnOptions,
}: JoinKeyPairsEditorProps) {
  const updatePair = (id: string, patch: Partial<JoinKeyPair>) => {
    onChange(
      pairs.map((pair) => (pair.id === id ? { ...pair, ...patch } : pair)),
    );
  };

  const removePair = (id: string) => {
    onChange(pairs.filter((pair) => pair.id !== id));
  };

  return (
    <div className="space-y-2">
      {pairs.length === 0 ? (
        <p className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-4 text-xs text-[var(--color-text-muted)]">
          Add at least one key pair. Each pair becomes an equality join key.
        </p>
      ) : (
        <ul className="space-y-2">
          {pairs.map((pair, index) => (
            <li
              key={pair.id}
              className="grid gap-2 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 sm:grid-cols-[1fr_1fr_auto]"
            >
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-[var(--color-text-muted)]">
                  Left (upstream) {pairs.length > 1 ? index + 1 : ""}
                </span>
                <SearchableCombobox
                  options={leftColumnOptions}
                  value={pair.left || null}
                  onValueChange={(value) => updatePair(pair.id, { left: value })}
                  placeholder="upstream.col"
                  emptyMessage="No upstream columns"
                  aria-label={`Join key left ${index + 1}`}
                />
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-[var(--color-text-muted)]">
                  Right (joined) {pairs.length > 1 ? index + 1 : ""}
                </span>
                <SearchableCombobox
                  options={rightColumnOptions}
                  value={pair.right || null}
                  onValueChange={(value) => updatePair(pair.id, { right: value })}
                  placeholder="joined.col"
                  emptyMessage="No joined columns"
                  aria-label={`Join key right ${index + 1}`}
                />
              </label>
              <div className="flex items-end justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-[var(--color-error)] hover:text-[var(--color-error)]"
                  onClick={() => removePair(pair.id)}
                  aria-label={`Remove key pair ${index + 1}`}
                  title="Remove key pair"
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onChange([...pairs, createJoinKeyPair()])}
      >
        <Plus className="size-4" aria-hidden />
        Add key pair
      </Button>
    </div>
  );
}
