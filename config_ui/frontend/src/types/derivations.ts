/** UI derivation models — adapter maps to engine `derivations[]` (§5.3.5). */

export type DerivationMode = "visual" | "advanced";

export type VisualOperation =
  | "CONCAT"
  | "ADD"
  | "SUBTRACT"
  | "MULTIPLY"
  | "DIVIDE"
  | "UPPERCASE"
  | "LOWERCASE"
  | "TRIM"
  | "REGEXP_REPLACE"
  | "CASE_WHEN";

export type VisualOperationDef = {
  value: VisualOperation;
  label: string;
  description: string;
  argLabels: string[];
  /** REGEXP_REPLACE uses args[0] as source column. */
  usesPatternFields?: boolean;
  advancedOnly?: boolean;
};

export const VISUAL_OPERATIONS: VisualOperationDef[] = [
  {
    value: "CONCAT",
    label: "CONCAT",
    description: "Concatenate two values",
    argLabels: ["First", "Second"],
  },
  {
    value: "ADD",
    label: "ADD",
    description: "Add two numeric columns",
    argLabels: ["Left", "Right"],
  },
  {
    value: "SUBTRACT",
    label: "SUBTRACT",
    description: "Subtract right from left",
    argLabels: ["Left", "Right"],
  },
  {
    value: "MULTIPLY",
    label: "MULTIPLY",
    description: "Multiply two columns",
    argLabels: ["Left", "Right"],
  },
  {
    value: "DIVIDE",
    label: "DIVIDE",
    description: "Divide left by right",
    argLabels: ["Numerator", "Denominator"],
  },
  {
    value: "UPPERCASE",
    label: "UPPERCASE",
    description: "Uppercase a text column",
    argLabels: ["Column"],
  },
  {
    value: "LOWERCASE",
    label: "LOWERCASE",
    description: "Lowercase a text column",
    argLabels: ["Column"],
  },
  {
    value: "TRIM",
    label: "TRIM",
    description: "Trim whitespace from a text column",
    argLabels: ["Column"],
  },
  {
    value: "REGEXP_REPLACE",
    label: "REGEXP_REPLACE",
    description: "Regex replace on one column",
    argLabels: ["Source column"],
    usesPatternFields: true,
  },
  {
    value: "CASE_WHEN",
    label: "CASE_WHEN",
    description: "Conditional logic — use Advanced mode",
    argLabels: [],
    advancedOnly: true,
  },
];

export type BlueprintDerivation = {
  id: string;
  variableName: string;
  mode: DerivationMode;
  operation: VisualOperation;
  args: string[];
  pattern: string;
  replacement: string;
  advancedExpression: string;
  comment: string;
};

export function createBlueprintDerivation(): BlueprintDerivation {
  return {
    id: crypto.randomUUID(),
    variableName: "",
    mode: "visual",
    operation: "CONCAT",
    args: ["", ""],
    pattern: "",
    replacement: "",
    advancedExpression: "",
    comment: "",
  };
}

export function cloneDerivations(
  derivations: BlueprintDerivation[],
): BlueprintDerivation[] {
  return derivations.map((derivation) => ({
    ...derivation,
    id: crypto.randomUUID(),
    args: [...derivation.args],
  }));
}

export function toDerivationRef(variableName: string): string {
  return `deriv.${variableName}`;
}

export function getVisualOperationDef(
  operation: VisualOperation,
): VisualOperationDef {
  return (
    VISUAL_OPERATIONS.find((entry) => entry.value === operation) ??
    VISUAL_OPERATIONS[0]
  );
}

export function defaultArgsForOperation(operation: VisualOperation): string[] {
  const def = getVisualOperationDef(operation);
  return def.argLabels.map(() => "");
}
