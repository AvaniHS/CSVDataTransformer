/** Insert a token into an expression string at the current caret range. */
export function insertTokenAtCaret(
  value: string,
  token: string,
  selectionStart: number,
  selectionEnd: number = selectionStart,
): { value: string; caret: number } {
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const before = value.slice(0, start);
  const after = value.slice(end);

  const needsSpaceBefore =
    before.length > 0 && !/[\s([{.]$/.test(before);
  const needsSpaceAfter =
    after.length > 0 && !/^[\s)\]},.]/.test(after);

  const inserted = `${needsSpaceBefore ? " " : ""}${token}${needsSpaceAfter ? " " : ""}`;
  const next = `${before}${inserted}${after}`;
  return { value: next, caret: before.length + inserted.length };
}
