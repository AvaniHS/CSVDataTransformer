/**
 * Frozen filter expression dialect (step **59** / §10.2 item 3).
 *
 * Config JSON must use sample-shaped references:
 * - Pre-filters / join ON / join pre-filters: `alias.column`
 * - Post-filters: bare `target_column`
 * - Never physical engine names: `alias__column`
 *
 * The engine may translate `alias.column` → `alias__column` at runtime;
 * Config UI must not emit that physical form in downloaded JSON.
 */

export type FilterDialectScope = "pre" | "join" | "post";

const PHYSICAL_COLUMN_REF = /\b[A-Za-z_][\w]*__[A-Za-z_][\w]*\b/;
const QUALIFIED_COLUMN_REF = /\b[A-Za-z_][\w]*\.[A-Za-z_][\w]*\b/;

export function containsPhysicalColumnRef(text: string): boolean {
  return PHYSICAL_COLUMN_REF.test(text);
}

export function containsQualifiedColumnRef(text: string): boolean {
  return QUALIFIED_COLUMN_REF.test(text);
}

export function assertSampleFilterReference(
  text: string,
  options: { scope: FilterDialectScope; field: string },
): void {
  const trimmed = text.trim();
  if (!trimmed) {
    return;
  }

  if (containsPhysicalColumnRef(trimmed)) {
    throw new Error(
      `${options.field}: filter dialect forbids physical column refs (alias__column); use ${
        options.scope === "post" ? "bare target_column" : "alias.column"
      }`,
    );
  }

  if (options.scope === "post" && containsQualifiedColumnRef(trimmed)) {
    throw new Error(
      `${options.field}: post-filter dialect requires bare target column names (not alias.column)`,
    );
  }
}

export function assertEngineFilterDialect(
  nodes: ReadonlyArray<Record<string, unknown>>,
  options: { scope: FilterDialectScope; fieldPrefix: string },
): void {
  nodes.forEach((node, index) => {
    assertEngineFilterNode(node, {
      scope: options.scope,
      field: `${options.fieldPrefix}[${index}]`,
    });
  });
}

function assertEngineFilterNode(
  node: Record<string, unknown>,
  options: { scope: FilterDialectScope; field: string },
): void {
  const kind = node.kind;
  if (kind === "expression" || node.type === "expression") {
    assertSampleFilterReference(String(node.value ?? ""), {
      scope: options.scope,
      field: `${options.field}.value`,
    });
    return;
  }

  if (kind === "group" || ("logic" in node && "conditions" in node)) {
    const conditions = Array.isArray(node.conditions) ? node.conditions : [];
    assertEngineFilterDialect(
      conditions.filter(
        (child): child is Record<string, unknown> =>
          typeof child === "object" && child !== null,
      ),
      {
        scope: options.scope,
        fieldPrefix: `${options.field}.conditions`,
      },
    );
    return;
  }

  assertSampleFilterReference(String(node.left ?? ""), {
    scope: options.scope,
    field: `${options.field}.left`,
  });

  const rightType = String(node.rightType ?? node.right_type ?? "literal");
  if (rightType === "column") {
    assertSampleFilterReference(String(node.right ?? ""), {
      scope: options.scope,
      field: `${options.field}.right`,
    });
  }
}

/** Drop any token that violates the frozen sample dialect. */
export function dialectSafeTokenValues(
  values: ReadonlyArray<string>,
  scope: FilterDialectScope,
): string[] {
  const safe: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || containsPhysicalColumnRef(trimmed)) {
      continue;
    }
    if (scope === "post") {
      if (containsQualifiedColumnRef(trimmed) || trimmed.includes(".")) {
        continue;
      }
    }
    safe.push(trimmed);
  }
  return safe;
}
