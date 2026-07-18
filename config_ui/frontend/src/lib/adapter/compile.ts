import { castUiToEngine, quoteConstantLiteral } from "@/lib/adapter/cast";
import { adaptDerivation } from "@/lib/adapter/derivations";
import { adaptFilterNodes } from "@/lib/adapter/filters";
import {
  adaptPreJoinKeys,
  PRE_JOIN_DERIVATIONS_FIELD,
} from "@/lib/adapter/preJoinKeys";
import { adaptPostFilterNodes } from "@/lib/adapter/postFilters";
import type { Blueprint } from "@/lib/blueprints";
import { resolveSourceFile } from "@/lib/joins/scope";
import {
  LOCAL_FILE_CONNECTION_REF,
  LOCAL_FILE_CONNECTION_TYPE,
  type UploadedSourceFile,
} from "@/types/files";
import { normalizeDerivedMappingRef } from "@/types/derivations";
import type { SessionMetadata } from "@/types/session";
import type { BlueprintMapping } from "@/types/mappings";

export type EngineConfig = {
  $schema: string;
  migration_id: string;
  client_id: string;
  version: string;
  connections: Record<string, unknown>;
  blueprints: Record<string, unknown>[];
};

export type CompileWorkspaceInput = {
  metadata: SessionMetadata;
  blueprints: Blueprint[];
  sourceFiles: UploadedSourceFile[];
  basePath?: string;
  targetPath?: string;
};

function adaptMapping(mapping: BlueprintMapping): Record<string, unknown> | null {
  const targetColumn = mapping.targetColumn.trim();
  if (!targetColumn) {
    return null;
  }

  let sourceType: "DIRECT" | "DERIVED" | "EXPRESSION" = "DIRECT";
  let sourceValue = mapping.sourceValue.trim();

  if (mapping.sourceType === "DERIVED") {
    sourceType = "DERIVED";
    const normalized = normalizeDerivedMappingRef(sourceValue);
    if (!normalized) {
      return null;
    }
    sourceValue = normalized;
  } else if (mapping.sourceType === "CONSTANT") {
    sourceType = "EXPRESSION";
    sourceValue = quoteConstantLiteral(sourceValue);
  } else if (mapping.sourceType === "EXPRESSION") {
    sourceType = "EXPRESSION";
  }

  if (!sourceValue) {
    return null;
  }

  const row: Record<string, unknown> = {
    target_column: targetColumn,
    source_type: sourceType,
    source_value: sourceValue,
    cast_to: castUiToEngine(mapping.castTo),
    is_nullable: mapping.isNullable,
  };

  if (
    mapping.sourceType !== "CONSTANT" &&
    mapping.defaultValue.trim().length > 0
  ) {
    row.default_value = mapping.defaultValue.trim();
  }

  return row;
}

function adaptBlueprint(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
): Record<string, unknown> {
  const rootFile = blueprint.sources.rootSourceFileId
    ? resolveSourceFile(sourceFiles, blueprint.sources.rootSourceFileId)
    : null;

  const joins = blueprint.joins.map((join) => {
    const file = resolveSourceFile(sourceFiles, join.sourceFileId);
    const row: Record<string, unknown> = {
      join_type: join.joinType,
      connection_ref: LOCAL_FILE_CONNECTION_REF,
      file_name: file?.fileName ?? "",
      alias: join.alias.trim(),
      conditions: adaptFilterNodes(join.conditions, "join"),
    };
    // Sample-shaped: omit empty join pre_filters (step 64).
    if (join.preFilters.length > 0) {
      row.pre_filters = adaptFilterNodes(join.preFilters, "join");
    }
    return row;
  });

  const derivations = blueprint.derivations
    .map((derivation) => adaptDerivation(derivation))
    .filter((entry): entry is Record<string, unknown> => entry !== null);

  const preJoinDerivations = adaptPreJoinKeys(blueprint.preJoinKeys ?? []);

  const mappings = blueprint.mappings
    .map((mapping) => adaptMapping(mapping))
    .filter((entry): entry is Record<string, unknown> => entry !== null);

  // Engine / REQUIREMENTS §7: mappings before post_filters in emitted JSON.
  // Official: pre_join_derivations after pre_filters, before sources/joins (§5.3.4 / Phase 9.21).
  return {
    sequence_order: blueprint.sequenceOrder,
    blueprint_id: blueprint.blueprintId,
    comment: blueprint.label,
    target: {
      connection_ref: LOCAL_FILE_CONNECTION_REF,
      file_name: blueprint.target.fileName.trim() || "output.csv",
    },
    sources: {
      root_table: {
        connection_ref: LOCAL_FILE_CONNECTION_REF,
        file_name: rootFile?.fileName ?? "",
        alias: blueprint.sources.rootAlias.trim() || "root",
      },
      joins,
    },
    pre_filters: adaptFilterNodes(blueprint.rootPreFilters, "pre"),
    ...(preJoinDerivations.length > 0
      ? { [PRE_JOIN_DERIVATIONS_FIELD]: preJoinDerivations }
      : {}),
    derivations,
    mappings,
    post_filters: adaptPostFilterNodes(blueprint.postFilters),
  };
}

export function compileWorkspaceToEngineConfig(
  input: CompileWorkspaceInput,
): EngineConfig {
  const {
    metadata,
    blueprints,
    sourceFiles,
    basePath = "./data/input/",
    targetPath = "./data/output/",
  } = input;

  return {
    $schema: "./schema/config.schema.json",
    migration_id: metadata.migrationId,
    client_id: metadata.clientId,
    version: metadata.version,
    connections: {
      [LOCAL_FILE_CONNECTION_REF]: {
        type: LOCAL_FILE_CONNECTION_TYPE,
        base_path: basePath,
        target_path: targetPath,
        file_options: {
          format: "CSV",
          encoding: "utf-8",
          delimiter: ",",
          quote_char: '"',
          header_row: true,
          max_file_size_mb: 100,
        },
      },
    },
    blueprints: [...blueprints]
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
      .map((blueprint) => adaptBlueprint(blueprint, sourceFiles)),
  };
}

export function formatEngineConfigJson(config: EngineConfig): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}
