import { describe, expect, it } from "vitest";

import { createBlueprint } from "@/lib/blueprints";
import {
  findUnavailablePreJoinKeyRefs,
  joinLeftOperandOptions,
  preJoinKeyOptionsForJoin,
} from "@/lib/preJoinKeys/joinOperands";
import { createFilterPredicate } from "@/types/filters";
import { LOCAL_FILE_CONNECTION_REF, type UploadedSourceFile } from "@/types/files";
import { createBlueprintPreJoinKey } from "@/types/preJoinKeys";

function mockSource(
  id: string,
  fileName: string,
  columns: string[],
  alias: string,
): UploadedSourceFile {
  return {
    id,
    fileName,
    alias,
    connectionRef: LOCAL_FILE_CONNECTION_REF,
    columns: columns.map((name) => ({ name, inferredType: "string" })),
    sampleRows: [],
  };
}

describe("joinOperands pre-join keys", () => {
  it("includes pre-join keys in left operands for the matching join", () => {
    const customers = mockSource(
      "src-c",
      "customers.csv",
      ["venture_id", "id"],
      "c",
    );
    const ventures = mockSource("src-v", "ventures.csv", ["id"], "v");

    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = customers.id;
    blueprint.sources.rootAlias = "c";
    blueprint.joins = [
      {
        id: "join-1",
        joinType: "LEFT",
        sourceFileId: ventures.id,
        alias: "v",
        conditions: [],
        preFilters: [],
      },
    ];

    const key = createBlueprintPreJoinKey();
    key.outputName = "effective_venture_id";
    blueprint.preJoinKeys = [key];

    const left = joinLeftOperandOptions(blueprint, [customers, ventures], 0);
    const values = left.map((option) => option.value);

    expect(values).toContain("c.venture_id");
    expect(values).toContain("c.effective_venture_id");
    expect(values).not.toContain("v.id");

    expect(
      preJoinKeyOptionsForJoin(blueprint, 0).map((option) => option.value),
    ).toEqual(["c.effective_venture_id"]);
  });

  it("flags out-of-order pre-join key refs for an earlier join", () => {
    const customers = mockSource("src-c", "customers.csv", ["id"], "c");
    const dept = mockSource("src-d", "dept.csv", ["id"], "d");
    const region = mockSource("src-r", "region.csv", ["id"], "r");

    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = customers.id;
    blueprint.sources.rootAlias = "c";
    blueprint.joins = [
      {
        id: "join-1",
        joinType: "LEFT",
        sourceFileId: dept.id,
        alias: "d",
        conditions: [],
        preFilters: [],
      },
      {
        id: "join-2",
        joinType: "LEFT",
        sourceFileId: region.id,
        alias: "r",
        conditions: [],
        preFilters: [],
      },
    ];

    const early = createBlueprintPreJoinKey();
    early.outputName = "root_key";
    const late = createBlueprintPreJoinKey();
    late.outputName = "after_first_join_key";
    blueprint.preJoinKeys = [early, late];

    // late key is index 1 → before join 1 → not available for join 0
    const predicate = createFilterPredicate();
    predicate.left = "d.after_first_join_key";
    predicate.right = "r.id";
    predicate.rightType = "column";

    // Wait - late key alias for beforeJoinIndex=1 is join[0].alias = "d"
    // So ref is d.after_first_join_key
    expect(
      findUnavailablePreJoinKeyRefs(blueprint, 0, [predicate]),
    ).toEqual(["d.after_first_join_key"]);

    expect(
      findUnavailablePreJoinKeyRefs(blueprint, 1, [predicate]),
    ).toEqual([]);
  });
});
