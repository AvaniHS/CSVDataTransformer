import type { MappingCastUi } from "@/types/mappings";

export type EngineCastType = "str" | "int64" | "float64" | "datetime64[ns]";

/** UI cast shorthand → engine dtype (§7). */
export function castUiToEngine(cast: MappingCastUi): EngineCastType {
  switch (cast) {
    case "int":
      return "int64";
    case "float":
      return "float64";
    case "bool":
      // Schema has no bool dtype; emit str for true/false literals.
      return "str";
    case "str":
    default:
      return "str";
  }
}

export function quoteConstantLiteral(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed;
  }
  return `'${trimmed.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** Split IN / NOT_IN comma lists into engine array literals. */
export function parseLiteralList(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
