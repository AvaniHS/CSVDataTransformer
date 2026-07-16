import { describe, expect, it } from "vitest";

import {
  findAdjacentUnlockedStep,
  getStepGate,
  resolveActiveStep,
} from "@/lib/blueprintSteps";
import { createBlueprint } from "@/lib/blueprints";
import { createTargetColumn } from "@/types/target";
import { createBlueprintPreJoinKey } from "@/types/preJoinKeys";

describe("blueprintSteps gates", () => {
  it("keeps Target and Sources unlocked with empty blueprint", () => {
    const blueprint = createBlueprint("Test");
    expect(getStepGate("target", blueprint).unlocked).toBe(true);
    expect(getStepGate("sources", blueprint).unlocked).toBe(true);
    expect(getStepGate("pre-join-keys", blueprint).unlocked).toBe(false);
    expect(getStepGate("joins", blueprint).unlocked).toBe(false);
    expect(getStepGate("mapping", blueprint).unlocked).toBe(false);
  });

  it("unlocks join-family steps after root source is set", () => {
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = "src-1";
    expect(getStepGate("pre-filters", blueprint).unlocked).toBe(true);
    expect(getStepGate("pre-join-keys", blueprint).unlocked).toBe(true);
    expect(getStepGate("joins", blueprint).unlocked).toBe(true);
    expect(getStepGate("derivations", blueprint).unlocked).toBe(true);
    expect(getStepGate("post-filters", blueprint).unlocked).toBe(false);
    expect(getStepGate("mapping", blueprint).unlocked).toBe(false);
  });

  it("unlocks Mapping and Post-filters when root source and target columns exist", () => {
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = "src-1";
    blueprint.target.columns = [createTargetColumn("id")];
    expect(getStepGate("mapping", blueprint).unlocked).toBe(true);
    expect(getStepGate("post-filters", blueprint).unlocked).toBe(true);
  });

  it("resolves active step away from a locked preferred step", () => {
    const blueprint = createBlueprint("Test");
    expect(resolveActiveStep("mapping", blueprint)).toBe("sources");
  });

  it("orders Pre-join keys before Joins in Prev/Next", () => {
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = "src-1";
    blueprint.target.columns = [createTargetColumn("id")];

    expect(findAdjacentUnlockedStep("sources", blueprint, 1)).toBe(
      "pre-filters",
    );
    expect(findAdjacentUnlockedStep("pre-filters", blueprint, 1)).toBe(
      "pre-join-keys",
    );
    expect(findAdjacentUnlockedStep("pre-join-keys", blueprint, 1)).toBe(
      "joins",
    );
    expect(findAdjacentUnlockedStep("derivations", blueprint, 1)).toBe(
      "mapping",
    );
    expect(findAdjacentUnlockedStep("mapping", blueprint, 1)).toBe(
      "post-filters",
    );
    expect(findAdjacentUnlockedStep("post-filters", blueprint, -1)).toBe(
      "mapping",
    );
    expect(findAdjacentUnlockedStep("target", blueprint, -1)).toBeNull();
  });
});

describe("preJoinKeys blueprint model", () => {
  it("defaults preJoinKeys to an empty array on new blueprints", () => {
    const blueprint = createBlueprint("Test");
    expect(blueprint.preJoinKeys).toEqual([]);
  });

  it("stores preJoinKeys on the blueprint object", () => {
    const blueprint = createBlueprint("Test");
    const key = createBlueprintPreJoinKey();
    key.outputName = "effective_venture_id";
    blueprint.preJoinKeys = [key];
    expect(blueprint.preJoinKeys[0]?.outputName).toBe("effective_venture_id");
  });
});
