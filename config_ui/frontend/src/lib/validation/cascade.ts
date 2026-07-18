import type { Blueprint } from "@/lib/blueprints";
import {
  blueprintScopeColumnOptions,
  derivationTokenOptions,
} from "@/lib/derivations/scope";
import {
  hasMergeKey,
  MERGE_KEY_REQUIRED_MESSAGE,
} from "@/lib/joins/conditions";
import {
  findUnavailablePreJoinKeyRefs,
  joinOnOperandOptions,
} from "@/lib/preJoinKeys/joinOperands";
import {
  columnOptionsForScopes,
  resolveSourceFile,
} from "@/lib/joins/scope";
import { qualifiedColumnOptions, targetColumnOptions } from "@/lib/filters/options";
import { mappingHasError } from "@/lib/mappings";
import type { UploadedSourceFile } from "@/types/files";
import type { FilterNode } from "@/types/filters";
import { NULL_FILTER_OPERATORS } from "@/types/filters";
import { isValidDerivationVariableName } from "@/types/derivations";
import type {
  ValidationIssue,
  ValidationReport,
  ValidationSection,
} from "@/types/validation";

const QUALIFIED_REF = /\b([a-zA-Z_][\w]*)\.([a-zA-Z_][\w]*)\b/g;

function issue(
  blueprint: Blueprint,
  section: ValidationSection,
  entityId: string,
  message: string,
): ValidationIssue {
  return {
    id: `${blueprint.id}:${section}:${entityId}:${message}`,
    blueprintId: blueprint.id,
    blueprintLabel: blueprint.label,
    section,
    entityId,
    message,
    blocking: true,
  };
}

function columnSet(values: string[]): Set<string> {
  return new Set(values);
}

function scanFilterNodes(
  nodes: FilterNode[],
  leftColumns: Set<string>,
  rightColumns: Set<string>,
  blueprint: Blueprint,
  section: ValidationSection,
  issues: ValidationIssue[],
): void {
  for (const node of nodes) {
    if (node.kind === "group") {
      scanFilterNodes(
        node.conditions,
        leftColumns,
        rightColumns,
        blueprint,
        section,
        issues,
      );
      continue;
    }

    if (node.kind === "expression") {
      if (!node.value.trim()) {
        issues.push(
          issue(blueprint, section, node.id, "Expression filter is empty"),
        );
        continue;
      }
      for (const match of node.value.matchAll(QUALIFIED_REF)) {
        const ref = `${match[1]}.${match[2]}`;
        if (section === "post-filters") {
          issues.push(
            issue(
              blueprint,
              section,
              node.id,
              `Post-filter expression must use unqualified target columns, not ${ref}`,
            ),
          );
          continue;
        }
        if (!leftColumns.has(ref) && !rightColumns.has(ref)) {
          issues.push(
            issue(
              blueprint,
              section,
              node.id,
              `Expression references missing column ${ref}`,
            ),
          );
        }
      }
      continue;
    }

    if (!node.left.trim()) {
      issues.push(
        issue(blueprint, section, node.id, "Predicate is missing a left column"),
      );
    } else if (!leftColumns.has(node.left)) {
      issues.push(
        issue(
          blueprint,
          section,
          node.id,
          `Unknown left column ${node.left}`,
        ),
      );
    }

    const isNullOp = (NULL_FILTER_OPERATORS as ReadonlySet<string>).has(
      node.operator,
    );
    if (isNullOp) {
      continue;
    }

    if (node.rightType === "column") {
      if (!node.right.trim()) {
        issues.push(
          issue(
            blueprint,
            section,
            node.id,
            "Predicate is missing a right column",
          ),
        );
      } else if (!rightColumns.has(node.right)) {
        issues.push(
          issue(
            blueprint,
            section,
            node.id,
            `Unknown right column ${node.right}`,
          ),
        );
      }
    } else if (!node.right.trim()) {
      issues.push(
        issue(
          blueprint,
          section,
          node.id,
          "Predicate is missing a literal value",
        ),
      );
    }
  }
}

function scanBlueprint(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const rootId = blueprint.sources.rootSourceFileId;
  const rootAlias = blueprint.sources.rootAlias.trim();

  if (rootId) {
    const rootFile = resolveSourceFile(sourceFiles, rootId);
    if (!rootFile) {
      issues.push(
        issue(
          blueprint,
          "sources",
          rootId,
          "Root source file was removed from the session",
        ),
      );
    } else if (!rootAlias) {
      issues.push(
        issue(blueprint, "sources", rootId, "Root alias is required"),
      );
    }
  }

  for (const includedId of blueprint.sources.includedSourceFileIds) {
    if (!resolveSourceFile(sourceFiles, includedId)) {
      issues.push(
        issue(
          blueprint,
          "sources",
          includedId,
          "Included source file was removed from the session",
        ),
      );
    }
  }

  const rootFile = rootId ? resolveSourceFile(sourceFiles, rootId) : null;
  const rootColumns = columnSet(
    rootFile && rootAlias
      ? qualifiedColumnOptions(rootAlias, rootFile.columns).map(
          (option) => option.value,
        )
      : [],
  );

  if (rootId && rootAlias) {
    scanFilterNodes(
      blueprint.rootPreFilters,
      rootColumns,
      rootColumns,
      blueprint,
      "pre-filters",
      issues,
    );
  }

  // Additional included sources without a join yet (pending pre-filters).
  for (const sourceFileId of blueprint.sources.includedSourceFileIds) {
    if (sourceFileId === rootId) {
      continue;
    }
    if (blueprint.joins.some((join) => join.sourceFileId === sourceFileId)) {
      continue;
    }
    const file = resolveSourceFile(sourceFiles, sourceFileId);
    const alias = file?.alias.trim() ?? "";
    const pending = (blueprint.pendingSourcePreFilters ?? {})[sourceFileId] ?? [];
    if (!pending.length) {
      continue;
    }
    const pendingColumns = columnSet(
      file && alias
        ? qualifiedColumnOptions(alias, file.columns).map((o) => o.value)
        : [],
    );
    scanFilterNodes(
      pending,
      pendingColumns,
      pendingColumns,
      blueprint,
      "pre-filters",
      issues,
    );
  }

  const seenPreJoinNames = new Set<string>();
  (blueprint.preJoinKeys ?? []).forEach((key) => {
    const name = key.outputName.trim();
    if (!name) {
      issues.push(
        issue(
          blueprint,
          "pre-join-keys",
          key.id,
          "Pre-join key output name is required",
        ),
      );
    } else {
      const lower = name.toLowerCase();
      if (seenPreJoinNames.has(lower)) {
        issues.push(
          issue(
            blueprint,
            "pre-join-keys",
            key.id,
            `Duplicate pre-join key name ${name}`,
          ),
        );
      }
      seenPreJoinNames.add(lower);
    }

    if (key.mode === "advanced" && !key.advancedExpression.trim() && !key.nativeCase) {
      issues.push(
        issue(
          blueprint,
          "pre-join-keys",
          key.id,
          "Pre-join key advanced expression is empty",
        ),
      );
    }
  });

  blueprint.joins.forEach((join, joinIndex) => {
    const file = resolveSourceFile(sourceFiles, join.sourceFileId);
    if (!join.sourceFileId || !file) {
      issues.push(
        issue(
          blueprint,
          "joins",
          join.id,
          "Join secondary file is missing or was removed",
        ),
      );
    }
    if (!join.alias.trim()) {
      issues.push(issue(blueprint, "joins", join.id, "Join alias is required"));
    }
    if (join.conditions.length === 0) {
      issues.push(
        issue(blueprint, "joins", join.id, "Join requires at least one ON condition"),
      );
    } else if (!hasMergeKey(join.conditions)) {
      issues.push(
        issue(blueprint, "joins", join.id, MERGE_KEY_REQUIRED_MESSAGE),
      );
    }

    const onColumns = columnSet(
      joinOnOperandOptions(blueprint, sourceFiles, joinIndex, join).map(
        (option) => option.value,
      ),
    );
    const joinedOnlyColumns = columnSet(
      file && join.alias.trim()
        ? columnOptionsForScopes(
            [{ alias: join.alias.trim(), sourceFileId: join.sourceFileId }],
            sourceFiles,
          ).map((o) => o.value)
        : [],
    );

    const unavailableKeys = findUnavailablePreJoinKeyRefs(
      blueprint,
      joinIndex,
      join.conditions,
    );
    for (const ref of unavailableKeys) {
      issues.push(
        issue(
          blueprint,
          "joins",
          join.id,
          `Pre-join key ${ref} is not available for this join (define it before join ${joinIndex + 1})`,
        ),
      );
    }

    // Compound ON may place joined-table cols on the left (sample contract).
    scanFilterNodes(
      join.conditions,
      onColumns,
      onColumns,
      blueprint,
      "joins",
      issues,
    );

    scanFilterNodes(
      join.preFilters,
      joinedOnlyColumns,
      joinedOnlyColumns,
      blueprint,
      "pre-filters",
      issues,
    );
  });

  const allColumns = columnSet(
    blueprintScopeColumnOptions(blueprint, sourceFiles).map((o) => o.value),
  );
  const derivOptions = derivationTokenOptions(blueprint.derivations);
  const derivSet = columnSet(derivOptions.map((o) => o.value));
  const knownTokens = new Set([...allColumns, ...derivSet]);

  for (const derivation of blueprint.derivations) {
    if (!derivation.variableName.trim()) {
      issues.push(
        issue(
          blueprint,
          "derivations",
          derivation.id,
          "Derivation variable name is required",
        ),
      );
    } else if (!isValidDerivationVariableName(derivation.variableName)) {
      issues.push(
        issue(
          blueprint,
          "derivations",
          derivation.id,
          `Derivation name "${derivation.variableName.trim()}" is invalid — use letters, numbers, underscore only (no spaces)`,
        ),
      );
    }

    if (derivation.mode === "advanced") {
      if (!derivation.advancedExpression.trim() && !derivation.nativeCase) {
        issues.push(
          issue(
            blueprint,
            "derivations",
            derivation.id,
            "Advanced expression is empty",
          ),
        );
      } else if (derivation.advancedExpression.trim()) {
        for (const match of derivation.advancedExpression.matchAll(
          QUALIFIED_REF,
        )) {
          const ref = `${match[1]}.${match[2]}`;
          if (!knownTokens.has(ref)) {
            issues.push(
              issue(
                blueprint,
                "derivations",
                derivation.id,
                `Expression references missing token ${ref}`,
              ),
            );
          }
        }
      }
      continue;
    }

    if (derivation.operation === "CASE_WHEN") {
      issues.push(
        issue(
          blueprint,
          "derivations",
          derivation.id,
          "CASE_WHEN must be configured in Advanced mode",
        ),
      );
      continue;
    }

    if (derivation.operation === "REGEXP_REPLACE") {
      const source = derivation.args[0]?.trim() ?? "";
      if (!source || !allColumns.has(source)) {
        issues.push(
          issue(
            blueprint,
            "derivations",
            derivation.id,
            "REGEXP_REPLACE source column is missing or invalid",
          ),
        );
      }
      continue;
    }

    for (const arg of derivation.args) {
      const trimmed = arg.trim();
      if (!trimmed) {
        issues.push(
          issue(
            blueprint,
            "derivations",
            derivation.id,
            "Derivation argument is empty",
          ),
        );
      } else if (!knownTokens.has(trimmed)) {
        issues.push(
          issue(
            blueprint,
            "derivations",
            derivation.id,
            `Unknown derivation argument ${trimmed}`,
          ),
        );
      }
    }
  }

  // G0 validates post-filters against mapped target_column names.
  const mappedTargetNames = blueprint.mappings
    .map((mapping) => mapping.targetColumn.trim())
    .filter((name) => name.length > 0);
  const targetColumnNames =
    mappedTargetNames.length > 0
      ? mappedTargetNames
      : blueprint.target.columns.map((column) => column.name);
  const targetColumns = columnSet(
    targetColumnOptions(targetColumnNames).map((option) => option.value),
  );

  scanFilterNodes(
    blueprint.postFilters,
    targetColumns,
    targetColumns,
    blueprint,
    "post-filters",
    issues,
  );

  const columnOptions = blueprintScopeColumnOptions(blueprint, sourceFiles);
  for (const mapping of blueprint.mappings) {
    if (mappingHasError(mapping, columnOptions, derivOptions)) {
      let message = mapping.targetColumn.trim()
        ? `Mapping for ${mapping.targetColumn} has an invalid value source`
        : "Mapping row is missing a target column";
      if (
        mapping.sourceType === "DERIVED" &&
        mapping.sourceValue.trim() &&
        !/^[a-zA-Z_][\w]*$/.test(
          mapping.sourceValue.trim().replace(/^deriv\./, ""),
        )
      ) {
        message = mapping.targetColumn.trim()
          ? `Mapping for ${mapping.targetColumn}: invalid DERIVED reference (use deriv.name — letters/numbers/underscore only)`
          : "Mapping row has an invalid DERIVED reference (use deriv.name)";
      } else if (
        mapping.sourceType === "DERIVED" &&
        mapping.sourceValue.trim() &&
        !mapping.sourceValue.trim().startsWith("deriv.")
      ) {
        message = mapping.targetColumn.trim()
          ? `Mapping for ${mapping.targetColumn}: Derived column must be deriv.{name}, not "${mapping.sourceValue.trim()}"`
          : `Derived column must be deriv.{name}, not "${mapping.sourceValue.trim()}"`;
      }
      issues.push(issue(blueprint, "mapping", mapping.id, message));
    }
  }

  return issues;
}

export function scanWorkspace(
  blueprints: Blueprint[],
  sourceFiles: UploadedSourceFile[],
): ValidationReport {
  const issues = blueprints.flatMap((blueprint) =>
    scanBlueprint(blueprint, sourceFiles),
  );
  return {
    issues,
    blockingCount: issues.filter((entry) => entry.blocking).length,
  };
}

export function issuesForEntity(
  issues: ValidationIssue[],
  entityId: string,
): ValidationIssue[] {
  return issues.filter((issue) => issue.entityId === entityId);
}

export function issuesForSection(
  issues: ValidationIssue[],
  blueprintId: string,
  section: ValidationSection,
): ValidationIssue[] {
  return issues.filter(
    (issue) => issue.blueprintId === blueprintId && issue.section === section,
  );
}

export function entityHasError(
  issues: ValidationIssue[],
  entityId: string,
): boolean {
  return issues.some((issue) => issue.entityId === entityId);
}
