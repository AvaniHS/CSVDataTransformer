/**
 * Classify engine mapping EXPRESSION values (step 62).
 *
 * Quoted string literals hydrate to the guided CONSTANT UI mode.
 * Formulas stay EXPRESSION and must never be reinterpreted as constants.
 */

/** True when `value` is exactly one quoted string literal. */
export function isQuotedStringLiteral(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 2) {
    return false;
  }

  const quote = trimmed[0];
  if (quote !== "'" && quote !== '"') {
    return false;
  }
  if (trimmed[trimmed.length - 1] !== quote) {
    return false;
  }

  let index = 1;
  const end = trimmed.length - 1;
  while (index < end) {
    const char = trimmed[index];
    if (char === "\\" && index + 1 < end) {
      index += 2;
      continue;
    }
    if (char === quote) {
      // Quote closed before the final character — not a single literal.
      return false;
    }
    index += 1;
  }
  return true;
}
