import { describe, expect, it } from "vitest";

import { createBlueprint } from "@/lib/blueprints";
import { preJoinKeyPlacementLabel } from "@/lib/preJoinKeys/labels";

describe("preJoinKey labels", () => {
  it("describes root placement before any join", () => {
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootAlias = "c";
    expect(preJoinKeyPlacementLabel(blueprint, 0)).toContain("before any join");
  });

  it("always places keys on root before joins (engine contract)", () => {
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootAlias = "c";
    blueprint.joins = [
      {
        id: "join-1",
        joinType: "LEFT",
        sourceFileId: "src-2",
        alias: "v",
        conditions: [],
        preFilters: [],
      },
      {
        id: "join-2",
        joinType: "LEFT",
        sourceFileId: "src-3",
        alias: "d",
        conditions: [],
        preFilters: [],
      },
    ];
    expect(preJoinKeyPlacementLabel(blueprint, 1)).toBe(
      "On c (before joins)",
    );
  });
});
