import { describe, expect, it } from "vitest";

import {
  castUiToEngine,
  quoteConstantLiteral,
} from "@/lib/adapter/cast";
import { compileWorkspaceToEngineConfig } from "@/lib/adapter/compile";
import {
  createBlueprint,
  reindexBlueprintSequence,
} from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import { createFilterPredicate } from "@/types/filters";
import { createBlueprintJoin } from "@/types/joins";
import { createBlueprintMapping } from "@/types/mappings";
import { createBlueprintPreJoinKey } from "@/types/preJoinKeys";
import { DEFAULT_SESSION_METADATA } from "@/types/session";
import { withRootSourceFile } from "@/types/sources";
import { createTargetColumn } from "@/types/target";

function mockSource(
  id: string,
  fileName: string,
  columns: string[],
): UploadedSourceFile {
  return {
    id,
    fileName,
    alias: "emp",
    connectionRef: "local_file_system",
    columns: columns.map((name) => ({ name, inferredType: "string" })),
    sampleRows: [],
  };
}

describe("castUiToEngine", () => {
  it("maps UI cast shorthand to engine dtypes", () => {
    expect(castUiToEngine("str")).toBe("str");
    expect(castUiToEngine("int")).toBe("int64");
    expect(castUiToEngine("float")).toBe("float64");
    expect(castUiToEngine("bool")).toBe("str");
  });
});

describe("quoteConstantLiteral", () => {
  it("wraps bare constants in single quotes", () => {
    expect(quoteConstantLiteral("USA")).toBe("'USA'");
    expect(quoteConstantLiteral("'ALREADY'")).toBe("'ALREADY'");
  });
});

describe("compileWorkspaceToEngineConfig", () => {
  it("emits sampleConfig-shaped JSON with mappings before post_filters", () => {
    const employees = mockSource("src-emp", "employees.csv", [
      "id",
      "email",
    ]);
    const blueprints = reindexBlueprintSequence([createBlueprint("Direct")]);
    blueprints[0].blueprintId = "bp_direct_one_source_one_target";
    blueprints[0].sources = withRootSourceFile(
      blueprints[0].sources,
      employees.id,
      "emp",
    );
    blueprints[0].target.fileName = "employees_export.csv";
    blueprints[0].target.columns = [
      createTargetColumn("employee_id"),
      createTargetColumn("email"),
    ];

    const idMapping = createBlueprintMapping("employee_id");
    idMapping.sourceType = "DIRECT";
    idMapping.sourceValue = "emp.id";
    idMapping.isNullable = false;

    const constMapping = createBlueprintMapping("country");
    constMapping.sourceType = "CONSTANT";
    constMapping.sourceValue = "USA";

    blueprints[0].mappings = [idMapping, constMapping];

    const post = createFilterPredicate();
    post.left = "employee_id";
    post.operator = "IS_NOT_NULL";
    blueprints[0].postFilters = [post];

    const config = compileWorkspaceToEngineConfig({
      metadata: {
        ...DEFAULT_SESSION_METADATA,
        migrationId: "mig_direct_mapping_demo_2026",
      },
      blueprints,
      sourceFiles: [employees],
    });

    expect(config.$schema).toBe("./schema/config.schema.json");
    expect(config.migration_id).toBe("mig_direct_mapping_demo_2026");
    expect(config.connections.local_file_system).toMatchObject({
      type: "LOCAL_FILE_DIRECTORY",
    });

    const blueprint = config.blueprints[0] as Record<string, unknown>;
    const keys = Object.keys(blueprint);
    expect(keys.indexOf("mappings")).toBeLessThan(keys.indexOf("post_filters"));

    expect(blueprint.post_filters).toEqual([
      { type: "expression", value: "employee_id.notna()" },
    ]);

    expect(blueprint).toMatchObject({
      sequence_order: 1,
      blueprint_id: "bp_direct_one_source_one_target",
      sources: {
        root_table: {
          file_name: "employees.csv",
          alias: "emp",
          connection_ref: "local_file_system",
        },
      },
      target: {
        file_name: "employees_export.csv",
        connection_ref: "local_file_system",
      },
    });

    const mappings = blueprint.mappings as Record<string, unknown>[];
    expect(mappings[0]).toMatchObject({
      source_type: "DIRECT",
      source_value: "emp.id",
      cast_to: "str",
    });
    expect(mappings[1]).toMatchObject({
      source_type: "EXPRESSION",
      source_value: "'USA'",
    });
  });

  it("adapts join conditions and connection refs", () => {
    const employees = mockSource("src-emp", "employees.csv", [
      "id",
      "department_id",
    ]);
    const departments = mockSource("src-dept", "departments.csv", ["id"]);
    departments.alias = "dep";

    const blueprints = reindexBlueprintSequence([createBlueprint("Join")]);
    blueprints[0].sources = withRootSourceFile(
      blueprints[0].sources,
      employees.id,
      "emp",
    );

    const join = createBlueprintJoin();
    join.sourceFileId = departments.id;
    join.alias = "dept";
    join.joinType = "LEFT";
    const predicate = createFilterPredicate();
    predicate.left = "emp.department_id";
    predicate.rightType = "column";
    predicate.right = "dept.id";
    join.conditions = [predicate];
    blueprints[0].joins = [join];

    const config = compileWorkspaceToEngineConfig({
      metadata: DEFAULT_SESSION_METADATA,
      blueprints,
      sourceFiles: [employees, departments],
    });

    const blueprint = config.blueprints[0] as {
      sources: { joins: Record<string, unknown>[] };
    };
    expect(blueprint.sources.joins[0]).toMatchObject({
      join_type: "LEFT",
      file_name: "departments.csv",
      alias: "dept",
      conditions: [
        {
          left: "emp.department_id",
          operator: "==",
          right: "dept.id",
          right_type: "column",
        },
      ],
    });
  });

  it("emits provisional pre_join_derivations separate from join ON and derivations", () => {
    const customers = mockSource("src-c", "customers.csv", [
      "venture_id",
      "id",
    ]);
    customers.alias = "c";
    const ventures = mockSource("src-v", "ventures.csv", ["id"]);
    ventures.alias = "v";

    const blueprints = reindexBlueprintSequence([createBlueprint("PreJoin")]);
    blueprints[0].sources = withRootSourceFile(
      blueprints[0].sources,
      customers.id,
      "c",
    );

    const key = createBlueprintPreJoinKey();
    key.outputName = "effective_venture_id";
    key.mode = "advanced";
    key.operation = "CASE_WHEN";
    key.advancedExpression =
      "CASE WHEN c.venture_id.isna() | (c.venture_id == 0) THEN 1 ELSE c.venture_id END";
    blueprints[0].preJoinKeys = [key];

    const join = createBlueprintJoin();
    join.sourceFileId = ventures.id;
    join.alias = "v";
    join.joinType = "LEFT";
    const predicate = createFilterPredicate();
    predicate.left = "c.effective_venture_id";
    predicate.rightType = "column";
    predicate.right = "v.id";
    join.conditions = [predicate];
    blueprints[0].joins = [join];

    const config = compileWorkspaceToEngineConfig({
      metadata: DEFAULT_SESSION_METADATA,
      blueprints,
      sourceFiles: [customers, ventures],
    });

    const blueprint = config.blueprints[0] as {
      pre_join_derivations?: Record<string, unknown>[];
      derivations: unknown[];
      sources: { joins: { conditions: Record<string, unknown>[] }[] };
    };

    expect(blueprint.pre_join_derivations).toEqual([
      {
        variable_name: "effective_venture_id",
        transform_type: "EXPRESSION",
        expression:
          "CASE WHEN c.venture_id.isna() | (c.venture_id == 0) THEN 1 ELSE c.venture_id END",
      },
    ]);
    expect(blueprint.derivations).toEqual([]);
    expect(blueprint.sources.joins[0].conditions).toEqual([
      {
        left: "c.effective_venture_id",
        operator: "==",
        right: "v.id",
        right_type: "column",
      },
    ]);
    expect(JSON.stringify(blueprint.sources.joins[0].conditions)).not.toContain(
      "CASE WHEN",
    );
  });
});
