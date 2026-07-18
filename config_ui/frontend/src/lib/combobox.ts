export type ComboboxOption = {
  value: string;
  label: string;
  /** Extra text included when type-to-filter runs (e.g. alias + column). */
  keywords?: string;
  disabled?: boolean;
};

export function filterComboboxOptions(
  options: ComboboxOption[],
  query: string,
): ComboboxOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return options;
  }

  return options.filter((option) => {
    const haystack = `${option.label} ${option.keywords ?? ""}`.toLowerCase();
    return haystack.includes(normalized);
  });
}
