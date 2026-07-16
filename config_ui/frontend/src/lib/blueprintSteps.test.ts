import { describe, expect, it } from "vitest";

import {
  findAdjacentUnlockedStep,
  getStepGate,
  resolveActiveStep,
} from "@/lib/blueprintSteps";
import { createBlueprint } from "@/lib/blueprints";
import { createTargetColumn } from "@/types/target";

describe("blueprintSteps gates", () => {
  it("keeps Target and Sources unlocked with empty blueprint", () => {
    const blueprint = createBlueprint("Test");
    expect(getStepGate("target", blueprint).unlocked).toBe(true);
    expect(getStepGate("sources", blueprint).unlocked).toBe(true);
    expect(getStepGate("joins", blueprint).unlocked).toBe(false);
    expect(getStepGate("mapping", blueprint).unlocked).toBe(false);
  });

  it("unlocks join-family steps after root source is set", () => {
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = "src-1";
    expect(getStepGate("pre-filters", blueprint).unlocked).toBe(true);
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

  it("orders Mapping before Post-filters in Prev/Next", () => {
    const blueprint = createBlueprint("Test");
    blueprint.sources.rootSourceFileId = "src-1";
    blueprint.target.columns = [createTargetColumn("id")];

    expect(findAdjacentUnlockedStep("sources", blueprint, 1)).toBe(
      "pre-filters",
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
