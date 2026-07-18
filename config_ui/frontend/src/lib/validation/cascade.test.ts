import { describe, expect, it } from "vitest";

import {
  createBlueprint,
  reindexBlueprintSequence,
} from "@/lib/blueprints";
import { scanWorkspace } from "@/lib/validation/cascade";
import type { UploadedSourceFile } from "@/types/files";
import { createFilterPredicate } from "@/types/filters";
import { createBlueprintJoin } from "@/types/joins";
import { createBlueprintMapping } from "@/types/mappings";
import { withRootSourceFile } from "@/types/sources";

function mockSource(
  id: string,
  fileName: string,
  columns: string[],
): UploadedSourceFile {
  return {
    id,
    fileName,
    alias: fileName.slice(0, 3),
    connectionRef: "local_file_system",
    columns: columns.map((name) => ({ name, inferredType: "string" })),
    sampleRows: [],
  };
}

describe("scanWorkspace cascade", () => {
  it("flags mappings that reference a removed source file", () => {
    const employees = mockSource("src-emp", "employees.csv", ["id", "email"]);
    const blueprints = reindexBlueprintSequence([createBlueprint("BP")]);
    blueprints[0].sources = withRootSourceFile(
      blueprints[0].sources,
      employees.id,
      "emp",
    );

    const mapping = createBlueprintMapping("employee_id");
    mapping.sourceType = "DIRECT";
    mapping.sourceValue = "emp.id";
    blueprints[0].mappings = [mapping];

    const healthy = scanWorkspace(blueprints, [employees]);
    expect(healthy.blockingCount).toBe(0);

    const broken = scanWorkspace(blueprints, []);
    expect(broken.blockingCount).toBeGreaterThan(0);
    expect(
      broken.issues.some((issue) =>
        issue.message.includes("Root source file was removed"),
      ),
    ).toBe(true);
    expect(
      broken.issues.some((issue) => issue.section === "mapping"),
    ).toBe(true);
  });

  it("flags joins whose secondary file was removed", () => {
    const employees = mockSource("src-emp", "employees.csv", [
      "id",
      "department_id",
    ]);
    const departments = mockSource("src-dept", "departments.csv", [
      "id",
      "name",
    ]);

    const blueprints = reindexBlueprintSequence([createBlueprint("BP")]);
    blueprints[0].sources = withRootSourceFile(
      blueprints[0].sources,
      employees.id,
      "emp",
    );

    const join = createBlueprintJoin();
    join.sourceFileId = departments.id;
    join.alias = "dept";
    const predicate = createFilterPredicate();
    predicate.left = "emp.department_id";
    predicate.operator = "==";
    predicate.rightType = "column";
    predicate.right = "dept.id";
    join.conditions = [predicate];
    blueprints[0].joins = [join];

    const healthy = scanWorkspace(blueprints, [employees, departments]);
    expect(healthy.blockingCount).toBe(0);

    const broken = scanWorkspace(blueprints, [employees]);
    expect(
      broken.issues.some(
        (issue) =>
          issue.section === "joins" &&
          issue.message.includes("secondary file is missing"),
      ),
    ).toBe(true);
  });

  it("allows joined-table columns on the left of compound join ON", () => {
    const orders = mockSource("src-ord", "sales_orders.csv", [
      "region_code",
      "product_sku",
    ]);
    const regions = mockSource("src-reg", "regions.csv", [
      "region_code",
      "region_name",
    ]);

    const blueprints = reindexBlueprintSequence([createBlueprint("BP")]);
    blueprints[0].sources = withRootSourceFile(
      blueprints[0].sources,
      orders.id,
      "ord",
    );
    blueprints[0].sources.includedSourceFileIds = [orders.id, regions.id];

    const join = createBlueprintJoin();
    join.sourceFileId = regions.id;
    join.alias = "reg";

    const mergeKey = createFilterPredicate();
    mergeKey.left = "ord.region_code";
    mergeKey.operator = "==";
    mergeKey.rightType = "column";
    mergeKey.right = "reg.region_code";

    const postMergeGuard = createFilterPredicate();
    postMergeGuard.left = "reg.region_name";
    postMergeGuard.operator = "IS_NOT_NULL";

    join.conditions = [
      mergeKey,
      {
        id: crypto.randomUUID(),
        kind: "group",
        logic: "OR",
        conditions: [postMergeGuard],
      },
    ];
    blueprints[0].joins = [join];

    const report = scanWorkspace(blueprints, [orders, regions]);
    expect(
      report.issues.filter((issue) =>
        issue.message.includes("Unknown left column"),
      ),
    ).toEqual([]);
    expect(report.blockingCount).toBe(0);
  });

  it("does not silently clear broken join/mapping state", () => {
    const employees = mockSource("src-emp", "employees.csv", ["id"]);
    const blueprints = reindexBlueprintSequence([createBlueprint("BP")]);
    blueprints[0].sources = withRootSourceFile(
      blueprints[0].sources,
      employees.id,
      "emp",
    );
    const mapping = createBlueprintMapping("id");
    mapping.sourceValue = "emp.id";
    blueprints[0].mappings = [mapping];

    scanWorkspace(blueprints, []);
    expect(blueprints[0].mappings).toHaveLength(1);
    expect(blueprints[0].mappings[0].sourceValue).toBe("emp.id");
  });
});
