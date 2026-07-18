import { describe, expect, it } from "vitest";

import { targetColumnOptions } from "@/lib/filters/options";
import { updateBlueprintPostFilters } from "@/lib/postFilters";
import {
  createBlueprint,
  reindexBlueprintSequence,
} from "@/lib/blueprints";
import { createFilterPredicate } from "@/types/filters";

describe("targetColumnOptions", () => {
  it("builds combobox options from unqualified target names", () => {
    expect(targetColumnOptions(["employee_id", " email ", ""])).toEqual([
      { value: "employee_id", label: "employee_id", keywords: "employee_id" },
      { value: "email", label: "email", keywords: "email" },
    ]);
  });
});

describe("updateBlueprintPostFilters", () => {
  it("updates postFilters on the matching blueprint", () => {
    const blueprints = reindexBlueprintSequence([createBlueprint("BP")]);
    const predicate = createFilterPredicate();
    predicate.left = "employee_id";
    predicate.operator = "IS_NOT_NULL";

    const next = updateBlueprintPostFilters(
      blueprints,
      blueprints[0].id,
      () => [predicate],
    );

    expect(next[0].postFilters).toHaveLength(1);
    expect(next[0].postFilters[0]).toMatchObject({
      kind: "predicate",
      left: "employee_id",
    });
  });

  it("no-ops for an unknown blueprint id", () => {
    const blueprints = reindexBlueprintSequence([createBlueprint("BP")]);
    const next = updateBlueprintPostFilters(blueprints, "missing", () => [
      createFilterPredicate(),
    ]);
    expect(next[0].postFilters).toEqual([]);
  });
});
