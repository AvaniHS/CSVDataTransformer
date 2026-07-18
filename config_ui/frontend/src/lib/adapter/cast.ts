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

export type EngineLiteral = string | number | boolean | null;

const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/**
 * Parse the editable IN / NOT_IN list without erasing literal types.
 *
 * Bare JSON numbers/booleans/null become typed engine literals. Quoted values
 * remain strings, allowing users and imported configs to distinguish `10`
 * from `"10"`. Other bare values remain strings for the dropdown-first UX.
 */
export function parseLiteralList(value: string): EngineLiteral[] {
  return splitLiteralList(value)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map(parseLiteral);
}

/** Parse a single editable literal (predicate right / CASE then). */
export function parseLiteral(value: string): EngineLiteral {
  return parseLiteralValue(value);
}

function splitLiteralList(value: string): string[] {
  const parts: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let escaped = false;

  for (const char of value) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === "\\" && quote !== null) {
      current += char;
      escaped = true;
      continue;
    }
    if (char === "'" || char === '"') {
      current += char;
      quote = quote === null ? char : quote === char ? null : quote;
      continue;
    }
    if (char === "," && quote === null) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }

  parts.push(current);
  return parts;
}

function parseLiteralValue(value: string): EngineLiteral {
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (typeof parsed === "string") {
        return parsed;
      }
    } catch {
      // Preserve malformed quoted input for server-side validation.
    }
  }
  if (value.startsWith("'") && value.endsWith("'")) {
    return value
      .slice(1, -1)
      .replace(/\\'/g, "'")
      .replace(/\\\\/g, "\\");
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  if (value === "null") {
    return null;
  }
  if (JSON_NUMBER.test(value)) {
    return Number(value);
  }
  return value;
}
