import { useState } from "react";

import { SearchableCombobox } from "@/components/SearchableCombobox";
import type { ComboboxOption } from "@/lib/combobox";

const DEMO_COLUMN_OPTIONS: ComboboxOption[] = [
  { value: "emp.id", label: "emp.id", keywords: "employee id" },
  { value: "emp.first_name", label: "emp.first_name", keywords: "employee" },
  { value: "emp.email", label: "emp.email", keywords: "employee mail" },
  { value: "dept.id", label: "dept.id", keywords: "department" },
  { value: "dept.name", label: "dept.name", keywords: "department" },
  { value: "deriv.full_name", label: "deriv.full_name", keywords: "derived" },
];

const JOIN_TYPE_OPTIONS: ComboboxOption[] = [
  { value: "INNER", label: "INNER" },
  { value: "LEFT", label: "LEFT" },
  { value: "RIGHT", label: "RIGHT" },
  { value: "OUTER", label: "OUTER" },
];

/** Step 3 scratch panel — removed when real fields wire in (steps 7+). */
export function ComboboxDemo() {
  const [column, setColumn] = useState<string | null>(null);
  const [joinType, setJoinType] = useState<string | null>("LEFT");

  return (
    <div className="space-y-4 not-italic">
      <p className="text-sm text-[var(--color-text-muted)]">
        Searchable combobox demo (checklist step 3). Type to filter, use arrow
        keys and Enter to select.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-text)]">
            Source column
          </span>
          <SearchableCombobox
            aria-label="Source column"
            options={DEMO_COLUMN_OPTIONS}
            value={column}
            onValueChange={setColumn}
            placeholder="Search columns…"
          />
        </label>

        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-text)]">Join type</span>
          <SearchableCombobox
            aria-label="Join type"
            options={JOIN_TYPE_OPTIONS}
            value={joinType}
            onValueChange={setJoinType}
            placeholder="Search join types…"
          />
        </label>
      </div>

      <p className="rounded-md bg-[var(--color-surface-muted)] px-3 py-2 font-mono text-xs text-[var(--color-text)]">
        Selected: column={column ?? "—"} · join={joinType ?? "—"}
      </p>
    </div>
  );
}
