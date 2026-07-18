import { describe, expect, it } from "vitest";

import {
  createBlueprint,
  reindexBlueprintSequence,
} from "@/lib/blueprints";
import {
  inferCastFromInferredType,
  mappingHasError,
  mappingsFromTargetColumns,
  updateBlueprintMappings,
} from "@/lib/mappings";
import {
  createBlueprintMapping,
  withValueSource,
} from "@/types/mappings";

describe("withValueSource", () => {
  it("clears source_value when value source changes", () => {
    const mapping = createBlueprintMapping("email");
    mapping.sourceValue = "emp.email";

    expect(withValueSource(mapping, "CONSTANT").sourceValue).toBe("");
    expect(withValueSource(mapping, "DERIVED").sourceType).toBe("DERIVED");
  });
});

describe("mappingsFromTargetColumns", () => {
  it("adds rows only for missing target columns", () => {
    const existing = [createBlueprintMapping("employee_id")];
    const next = mappingsFromTargetColumns(existing, [
      "employee_id",
      "email",
      "status",
    ]);

    expect(next).toHaveLength(3);
    expect(next.map((row) => row.targetColumn)).toEqual([
      "employee_id",
      "email",
      "status",
    ]);
  });
});

describe("mappingHasError", () => {
  const columns = [{ value: "emp.id", label: "emp.id" }];
  const derivations = [{ value: "deriv.full_name", label: "deriv.full_name" }];

  it("flags blank target column", () => {
    expect(
      mappingHasError(createBlueprintMapping(""), columns, derivations),
    ).toBe(true);
  });

  it("flags unknown DIRECT column", () => {
    const mapping = createBlueprintMapping("id");
    mapping.sourceType = "DIRECT";
    mapping.sourceValue = "emp.missing";
    expect(mappingHasError(mapping, columns, derivations)).toBe(true);
  });

  it("accepts valid DERIVED reference", () => {
    const mapping = createBlueprintMapping("name");
    mapping.sourceType = "DERIVED";
    mapping.sourceValue = "deriv.full_name";
    expect(mappingHasError(mapping, columns, derivations)).toBe(false);
  });

  it("accepts bare derivation name and treats it as deriv.name", () => {
    const mapping = createBlueprintMapping("name");
    mapping.sourceType = "DERIVED";
    mapping.sourceValue = "full_name";
    expect(mappingHasError(mapping, columns, derivations)).toBe(false);
  });

  it("flags DERIVED refs with spaces (invalid G0 identifier)", () => {
    const mapping = createBlueprintMapping("name");
    mapping.sourceType = "DERIVED";
    mapping.sourceValue = "deriv.full name";
    expect(mappingHasError(mapping, columns, derivations)).toBe(true);
  });

  it("flags blank EXPRESSION value", () => {
    const mapping = createBlueprintMapping("flag");
    mapping.sourceType = "EXPRESSION";
    mapping.sourceValue = "";
    expect(mappingHasError(mapping, columns, derivations)).toBe(true);
  });

  it("accepts non-blank EXPRESSION formula without pool membership", () => {
    const mapping = createBlueprintMapping("flag");
    mapping.sourceType = "EXPRESSION";
    mapping.sourceValue = "ord.qty.where(ord.qty < 0)";
    expect(mappingHasError(mapping, columns, derivations)).toBe(false);
  });
});

describe("inferCastFromInferredType", () => {
  it("maps sample types to UI cast shorthand", () => {
    expect(inferCastFromInferredType("number")).toBe("int");
    expect(inferCastFromInferredType("boolean")).toBe("bool");
    expect(inferCastFromInferredType("string")).toBe("str");
  });
});

describe("updateBlueprintMappings", () => {
  it("updates mappings on the matching blueprint", () => {
    const blueprints = reindexBlueprintSequence([createBlueprint("BP")]);
    const row = createBlueprintMapping("employee_id");

    const next = updateBlueprintMappings(blueprints, blueprints[0].id, () => [
      row,
    ]);

    expect(next[0].mappings).toHaveLength(1);
    expect(next[0].mappings[0].targetColumn).toBe("employee_id");
  });
});
