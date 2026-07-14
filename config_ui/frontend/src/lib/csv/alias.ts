/** Suggest a short SQL-style alias from a CSV filename (§5.2). */

export function suggestSourceAlias(
  fileName: string,
  existingAliases: ReadonlySet<string>,
): string {
  const stem = fileName
    .replace(/\.[^.]+$/u, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/gu, "_")
    .replace(/^_+|_+$/gu, "");

  let base = stem.length <= 4 ? stem : stem.slice(0, 3);
  if (!base) {
    base = "src";
  }

  let candidate = base;
  let suffix = 2;
  while (existingAliases.has(candidate)) {
    candidate = `${base}${suffix}`;
    suffix += 1;
  }

  return candidate;
}
