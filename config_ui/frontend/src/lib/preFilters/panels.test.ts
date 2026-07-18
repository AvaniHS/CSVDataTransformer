import { describe, expect, it } from "vitest";

import { createBlueprint } from "@/lib/blueprints";
import {
  listPreFilterSourcePanels,
  rewriteFilterAlias,
} from "@/lib/preFilters/panels";
import type { UploadedSourceFile } from "@/types/files";
import {
  createFilterExpression,
  createFilterPredicate,
} from "@/types/filters";
import { createBlueprintJoin } from "@/types/joins";

function sourceFile(
  id: string,
  fileName: string,
  alias: string,
): UploadedSourceFile {
  return {
    id,
    fileName,
    alias,
    connectionRef: "local_file_system",
    columns: [
      { name: "id", inferredType: "string" },
      { name: "name", inferredType: "string" },
    ],
    sampleRows: [],
  };
}

describe("listPreFilterSourcePanels", () => {
  it("lists root then included sources in order (not join-framed)", () => {
    const blueprint = createBlueprint("BP");
    blueprint.sources = {
      rootSourceFileId: "emp",
      rootAlias: "emp",
      includedSourceFileIds: ["emp", "dept", "loc"],
    };
    blueprint.joins = [
      {
        ...createBlueprintJoin(),
        sourceFileId: "dept",
        alias: "dept",
      },
    ];
    blueprint.pendingSourcePreFilters = {
      loc: [createFilterPredicate()],
    };

    const files = [
      sourceFile("emp", "employees.csv", "emp"),
      sourceFile("dept", "departments.csv", "dept"),
      sourceFile("loc", "locations.csv", "loc"),
    ];

    const panels = listPreFilterSourcePanels(blueprint, files);

    expect(panels.map((panel) => panel.sourceFileId)).toEqual([
      "emp",
      "dept",
      "loc",
    ]);
    expect(panels[0].kind).toBe("root");
    expect(panels[1].pendingJoin).toBe(false);
    expect(panels[1].join?.alias).toBe("dept");
    expect(panels[2].pendingJoin).toBe(true);
    expect(panels[2].filters).toHaveLength(1);
  });
});

describe("rewriteFilterAlias", () => {
  it("rewrites qualified refs in predicates and expressions", () => {
    const predicate = createFilterPredicate();
    predicate.left = "dept.name";
    predicate.right = "dept.id";
    predicate.rightType = "column";

    const expression = createFilterExpression();
    expression.value = "dept.name == 'AI Engg'";

    const rewritten = rewriteFilterAlias(
      [predicate, expression],
      "dept",
      "d",
    );

    expect(rewritten[0]).toMatchObject({
      kind: "predicate",
      left: "d.name",
      right: "d.id",
    });
    expect(rewritten[1]).toMatchObject({
      kind: "expression",
      value: "d.name == 'AI Engg'",
    });
  });
});
