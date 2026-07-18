import { describe, expect, it } from "vitest";

import { createBlueprint } from "@/lib/blueprints";
import {
  applyPreJoinKeyRecipe,
  nullZeroDefaultExpression,
} from "@/lib/preJoinKeys/recipes";
import { scopeTokensForPreJoinKey } from "@/lib/preJoinKeys/scope";
import { createBlueprintPreJoinKey } from "@/types/preJoinKeys";
import type { UploadedSourceFile } from "@/types/files";
import { LOCAL_FILE_CONNECTION_REF } from "@/types/files";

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

describe("preJoinKeys scope", () => {
  it("excludes the joined table from tokens before the first join", () => {
    const customers = mockSource("src-c", "customers.csv", ["venture_id", "id"], "c");
    const ventures = mockSource("src-v", "ventures.csv", ["id", "name"], "v");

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

    const tokens = scopeTokensForPreJoinKey(
      blueprint,
      [customers, ventures],
      [],
      0,
    );
    const values = tokens.map((token) => token.value);

    expect(values).toContain("c.venture_id");
    expect(values).not.toContain("v.id");
    expect(values).not.toContain("v.name");
  });

  it("includes earlier pre-join key outputs as tokens", () => {
    const customers = mockSource("src-c", "customers.csv", ["venture_id"], "c");
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = customers.id;
    blueprint.sources.rootAlias = "c";

    const prior = createBlueprintPreJoinKey();
    prior.outputName = "effective_venture_id";
    blueprint.preJoinKeys = [prior];

    const tokens = scopeTokensForPreJoinKey(
      blueprint,
      [customers],
      blueprint.preJoinKeys,
      1,
    );
    expect(tokens.map((token) => token.value)).toContain(
      "c.effective_venture_id",
    );
  });
});

describe("preJoinKeys recipes", () => {
  it("builds null/zero CASE starter in Advanced mode", () => {
    const draft = createBlueprintPreJoinKey();
    draft.outputName = "effective_venture_id";
    const next = applyPreJoinKeyRecipe(
      draft,
      "null_zero_default",
      "c.venture_id",
    );

    expect(next.mode).toBe("advanced");
    expect(next.operation).toBe("CASE_WHEN");
    expect(next.advancedExpression).toBe(
      nullZeroDefaultExpression("c.venture_id"),
    );
    expect(next.advancedExpression).toContain("c.venture_id");
    expect(next.advancedExpression).toContain("THEN 1");
  });
});
