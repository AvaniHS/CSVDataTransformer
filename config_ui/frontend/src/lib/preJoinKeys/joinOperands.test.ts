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
  it("includes pre-join keys first in left operands for every join", () => {
    const customers = mockSource(
      "src-c",
      "customers.csv",
      ["venture_id", "id"],
      "c",
    );
    const ventures = mockSource("src-v", "ventures.csv", ["id"], "v");
    const regions = mockSource("src-r", "regions.csv", ["id"], "r");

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
      {
        id: "join-2",
        joinType: "LEFT",
        sourceFileId: regions.id,
        alias: "r",
        conditions: [],
        preFilters: [],
      },
    ];

    const first = createBlueprintPreJoinKey();
    first.outputName = "effective_venture_id";
    const second = createBlueprintPreJoinKey();
    second.outputName = "effective_region_id";
    blueprint.preJoinKeys = [first, second];

    const leftJoin0 = joinLeftOperandOptions(blueprint, [customers, ventures, regions], 0);
    expect(leftJoin0[0]?.value).toBe("c.effective_venture_id");
    expect(leftJoin0[1]?.value).toBe("c.effective_region_id");
    expect(leftJoin0.map((option) => option.value)).toContain("c.venture_id");
    expect(leftJoin0.map((option) => option.value)).not.toContain("v.id");

    // Second join still sees both keys (engine runs all pre-join keys before joins).
    const leftJoin1 = joinLeftOperandOptions(
      blueprint,
      [customers, ventures, regions],
      1,
    );
    expect(leftJoin1.map((option) => option.value)).toEqual(
      expect.arrayContaining([
        "c.effective_venture_id",
        "c.effective_region_id",
        "c.venture_id",
        "v.id",
      ]),
    );

    expect(
      preJoinKeyOptionsForJoin(blueprint, 0).map((option) => option.value),
    ).toEqual(["c.effective_venture_id", "c.effective_region_id"]);
  });

  it("does not flag defined pre-join keys as unavailable on later joins", () => {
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
    late.outputName = "second_key";
    blueprint.preJoinKeys = [early, late];

    const predicate = createFilterPredicate();
    predicate.left = "c.second_key";
    predicate.right = "d.id";
    predicate.rightType = "column";

    expect(findUnavailablePreJoinKeyRefs(blueprint, 0, [predicate])).toEqual(
      [],
    );
    expect(findUnavailablePreJoinKeyRefs(blueprint, 1, [predicate])).toEqual(
      [],
    );
  });
});
