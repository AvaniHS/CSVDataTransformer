import { dialectSafeTokenValues } from "@/lib/adapter/filterDialect";
import type { ComboboxOption } from "@/lib/combobox";
import type { ColumnSchema } from "@/types/files";

export function qualifiedColumnOptions(
  alias: string,
  columns: ColumnSchema[],
): ComboboxOption[] {
  const safeAlias = alias.trim();
  const options: ComboboxOption[] = [];
  for (const column of columns) {
    const qualified = `${safeAlias}.${column.name.trim()}`;
    if (dialectSafeTokenValues([qualified], "pre").length === 0) {
      continue;
    }
    options.push({
      value: qualified,
      label: qualified,
      keywords: `${safeAlias} ${column.name} ${column.inferredType}`,
    });
  }
  return options;
}

/** Post-filters use unqualified target column names (step 59 dialect). */
export function targetColumnOptions(
  columnNames: ReadonlyArray<string>,
): ComboboxOption[] {
  return dialectSafeTokenValues(columnNames, "post").map((name) => ({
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
