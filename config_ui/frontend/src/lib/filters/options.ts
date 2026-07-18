import type { ComboboxOption } from "@/lib/combobox";
import type { ColumnSchema } from "@/types/files";

export function qualifiedColumnOptions(
  alias: string,
  columns: ColumnSchema[],
): ComboboxOption[] {
  return columns.map((column) => {
    const qualified = `${alias}.${column.name}`;
    return {
      value: qualified,
      label: qualified,
      keywords: `${alias} ${column.name} ${column.inferredType}`,
    };
  });
}

/** Post-filters use unqualified target column names (§5.3.6). */
export function targetColumnOptions(
  columnNames: ReadonlyArray<string>,
): ComboboxOption[] {
  return columnNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .map((name) => ({
      value: name,
      label: name,
      keywords: name,
    }));
}

export const RIGHT_TYPE_OPTIONS: ComboboxOption[] = [
  { value: "literal", label: "Literal" },
  { value: "column", label: "Column" },
];

export const LOGIC_OPTIONS: ComboboxOption[] = [
  { value: "AND", label: "AND" },
  { value: "OR", label: "OR" },
];

export const FILTER_OPERATOR_OPTIONS: ComboboxOption[] = [
  { value: "==", label: "==" },
  { value: "!=", label: "!=" },
  { value: "<", label: "<" },
  { value: "<=", label: "<=" },
  { value: ">", label: ">" },
  { value: ">=", label: ">=" },
  { value: "IN", label: "IN" },
  { value: "NOT_IN", label: "NOT_IN" },
  { value: "LIKE", label: "LIKE" },
  { value: "NOT_LIKE", label: "NOT_LIKE" },
  { value: "IS_NULL", label: "IS_NULL" },
  { value: "IS_NOT_NULL", label: "IS_NOT_NULL" },
];
