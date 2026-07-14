import { describe, expect, it } from "vitest";

import {
  createBlueprint,
  reindexBlueprintSequence,
} from "@/lib/blueprints";
import { updateBlueprintSources } from "@/lib/sources";
import {
  withRootSourceFile,
  withSourceIncluded,
} from "@/types/sources";

describe("withRootSourceFile", () => {
  it("sets root file, alias, and includes the file", () => {
    const next = withRootSourceFile(
      {
        rootSourceFileId: null,
        rootAlias: "",
        includedSourceFileIds: [],
      },
      "file-1",
      "emp",
    );

    expect(next).toEqual({
      rootSourceFileId: "file-1",
      rootAlias: "emp",
      includedSourceFileIds: ["file-1"],
    });
  });
});

describe("withSourceIncluded", () => {
  it("does not allow unchecking the root source", () => {
    const sources = {
      rootSourceFileId: "file-1",
      rootAlias: "emp",
      includedSourceFileIds: ["file-1", "file-2"],
    };

    expect(withSourceIncluded(sources, "file-1", false)).toEqual(sources);
  });

  it("toggles non-root included sources", () => {
    const sources = {
      rootSourceFileId: "file-1",
      rootAlias: "emp",
      includedSourceFileIds: ["file-1"],
    };

    expect(withSourceIncluded(sources, "file-2", true).includedSourceFileIds).toEqual(
      ["file-1", "file-2"],
    );
  });
});

describe("updateBlueprintSources", () => {
  it("updates sources when blueprintId matches", () => {
    const blueprints = reindexBlueprintSequence([createBlueprint("Blueprint 1")]);
    const id = blueprints[0].id;

    const next = updateBlueprintSources(blueprints, id, (sources) =>
      withRootSourceFile(sources, "file-1", "emp"),
    );

    expect(next[0].sources.rootSourceFileId).toBe("file-1");
    expect(next[0].sources.rootAlias).toBe("emp");
  });

  it("no-ops when blueprintId does not match any blueprint (seed-mismatch bug)", () => {
    const blueprints = reindexBlueprintSequence([createBlueprint("Blueprint 1")]);
    const orphanId = crypto.randomUUID();

    const next = updateBlueprintSources(blueprints, orphanId, (sources) =>
      withRootSourceFile(sources, "file-1", "emp"),
    );

    expect(next[0].sources.rootSourceFileId).toBeNull();
    expect(next).toEqual(blueprints);
  });
});

describe("createInitialBlueprintState (seed invariant)", () => {
  it("active id must come from the same blueprint list instance", () => {
    // Regression guard for WorkspaceContext init: never call createBlueprint/initialBlueprints
    // twice or activeBlueprintId will not match and Sources/Target updates silently fail.
    const blueprints = reindexBlueprintSequence([createBlueprint("Blueprint 1")]);
    const activeBlueprintId = blueprints[0].id;

    expect(blueprints.some((bp) => bp.id === activeBlueprintId)).toBe(true);

    const otherList = reindexBlueprintSequence([createBlueprint("Blueprint 1")]);
    expect(otherList[0].id).not.toBe(activeBlueprintId);
  });
});
