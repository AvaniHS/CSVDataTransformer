import type { BlueprintDerivation, VisualOperation } from "@/types/derivations";
import { getVisualOperationDef } from "@/types/derivations";
import { summarizeNativeCase } from "@/types/caseDerivations";

function isQualifiedColumn(value: string): boolean {
  return /^[a-zA-Z_][\w]*\.[a-zA-Z_][\w]*$/.test(value.trim());
}

function formatOperand(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  if (isQualifiedColumn(trimmed) || trimmed.startsWith("deriv.")) {
    return trimmed;
  }
  return `'${trimmed.replace(/'/g, "''")}'`;
}

export function visualToAdvancedExpression(
  derivation: BlueprintDerivation,
): string | null {
  const [a, b] = derivation.args;

  switch (derivation.operation) {
    case "CONCAT":
      if (!a?.trim() || !b?.trim()) {
        return null;
      }
      return `${formatOperand(a)} + ${formatOperand(b)}`;
    case "ADD":
      if (!a?.trim() || !b?.trim()) {
        return null;
      }
      return `${formatOperand(a)} + ${formatOperand(b)}`;
    case "SUBTRACT":
      if (!a?.trim() || !b?.trim()) {
        return null;
      }
      return `${formatOperand(a)} - ${formatOperand(b)}`;
    case "MULTIPLY":
      if (!a?.trim() || !b?.trim()) {
        return null;
      }
      return `${formatOperand(a)} * ${formatOperand(b)}`;
    case "DIVIDE":
      if (!a?.trim() || !b?.trim()) {
        return null;
      }
      return `${formatOperand(a)} / ${formatOperand(b)}`;
    case "UPPERCASE":
      return a?.trim() ? `${formatOperand(a)}.str.upper()` : null;
    case "LOWERCASE":
      return a?.trim() ? `${formatOperand(a)}.str.lower()` : null;
    case "TRIM":
      return a?.trim() ? `${formatOperand(a)}.str.strip()` : null;
    case "REGEXP_REPLACE":
    case "CASE_WHEN":
      return null;
    default:
      return null;
  }
}

export function operationSummary(derivation: BlueprintDerivation): string {
  if (derivation.nativeCase?.branches.length) {
    return summarizeNativeCase(derivation.nativeCase);
  }

  if (derivation.mode === "advanced") {
    const preview = derivation.advancedExpression.trim();
    return preview.length > 60 ? `${preview.slice(0, 60)}…` : preview || "Advanced expression";
  }

  const def = getVisualOperationDef(derivation.operation);
  if (derivation.operation === "REGEXP_REPLACE") {
    return `${def.label} on ${derivation.args[0] || "—"}`;
  }

  const args = derivation.args.filter((arg) => arg.trim()).join(", ");
  return args ? `${def.label}(${args})` : def.label;
}

export function setOperation(
  derivation: BlueprintDerivation,
  operation: VisualOperation,
): BlueprintDerivation {
  const def = getVisualOperationDef(operation);
  return {
    ...derivation,
    operation,
    args: def.argLabels.map(() => ""),
    pattern: def.usesPatternFields ? derivation.pattern : "",
    replacement: def.usesPatternFields ? derivation.replacement : "",
    mode: def.advancedOnly ? "advanced" : derivation.mode,
    nativeCase: null,
  };
}
