import { cn } from "@/lib/utils";
import type { ColumnSchema } from "@/types/files";

type SchemaPreviewTableProps = {
  columns: ColumnSchema[];
  rows?: Record<string, string>[];
  emptyMessage?: string;
  className?: string;
  /**
   * When set, the table body scrolls inside this max height and thead stays sticky.
   * Omit for unbounded height (parent may still scroll).
   */
  maxBodyHeightClassName?: string;
};

/**
 * Schema / sample-row table.
 * Uses a single overflow container so sticky headers work while scrolling vertically,
 * and wide column sets scroll horizontally.
 */
export function SchemaPreviewTable({
  columns,
  rows = [],
  emptyMessage = "No sample rows.",
  className,
  maxBodyHeightClassName = "max-h-[min(28rem,55vh)]",
}: SchemaPreviewTableProps) {
  if (columns.length === 0) {
    return (
      <p className="text-xs text-[var(--color-text-muted)]">{emptyMessage}</p>
    );
  }

  const columnNames = columns.map((column) => column.name);

  return (
    <div
      className={cn(
        "min-h-0 overflow-auto rounded-md border border-[var(--color-border-subtle)]",
        maxBodyHeightClassName,
        className,
      )}
    >
      <table className="w-max min-w-full border-separate border-spacing-0 text-left text-xs">
        <thead className="sticky top-0 z-10">
          <tr>
            {columns.map((column) => (
              <th
                key={column.name}
                scope="col"
                className="whitespace-nowrap border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3 py-2 font-semibold text-[var(--color-text)]"
              >
                <span>{column.name}</span>
                <span className="mt-0.5 block font-normal text-[var(--color-text-subtle)]">
                  {column.inferredType}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="bg-[var(--color-surface)] px-3 py-3 text-[var(--color-text-muted)]"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`}>
                {columnNames.map((name) => (
                  <td
                    key={`${rowIndex}-${name}`}
                    className="whitespace-nowrap border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-3 py-2 text-[var(--color-text-muted)] last:border-b-0"
                  >
                    {row[name] ?? ""}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
