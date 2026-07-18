/** Config validate / generate / export API. */

import { apiRequest, ApiError, type ApiErrorBody } from "@/api/client";
import type { WorkspaceSnapshot } from "@/api/session";
import type { EngineConfig } from "@/lib/adapter/compile";
import type { ValidationIssue, ValidationSection } from "@/types/validation";

export type ValidateResponse = {
  valid: boolean;
  message: string;
};

export type GenerateResponse = {
  sessionId: string;
  config: EngineConfig;
};

export type ImportResponse = {
  sessionId: string;
  workspace: WorkspaceSnapshot;
  message: string;
};

export async function validateConfig(
  config: EngineConfig,
): Promise<ValidateResponse> {
  return apiRequest<ValidateResponse>("/config/validate", {
    method: "POST",
    body: JSON.stringify({ config }),
  });
}

export async function generateConfig(
  sessionId: string,
): Promise<GenerateResponse> {
  return apiRequest<GenerateResponse>("/config/generate", {
    method: "POST",
    body: JSON.stringify({ sessionId }),
  });
}

export async function importConfig(
  sessionId: string,
  config: EngineConfig | Record<string, unknown>,
): Promise<ImportResponse> {
  return apiRequest<ImportResponse>("/config/import", {
    method: "POST",
    body: JSON.stringify({ sessionId, config }),
  });
}

export function downloadConfigJson(
  config: EngineConfig,
  filename?: string,
): void {
  const text = `${JSON.stringify(config, null, 2)}\n`;
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename ?? `${config.migration_id || "config"}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function sectionFromPath(path: string): ValidationSection {
  const lower = path.toLowerCase();
  if (lower.includes("post_filter")) return "post-filters";
  if (lower.includes("pre_filter")) return "pre-filters";
  if (lower.includes("mapping")) return "mapping";
  if (lower.includes("derivation")) return "derivations";
  if (lower.includes("join")) return "joins";
  if (lower.includes("target")) return "target";
  return "sources";
}

function blueprintIndexFromPath(path: string): number | null {
  const match = /blueprints\[(\d+)\]/.exec(path);
  if (!match) {
    return null;
  }
  return Number(match[1]);
}

export function mapG0ErrorToIssues(
  body: ApiErrorBody,
  blueprints: Array<{ id: string; label: string; blueprintId: string }>,
): ValidationIssue[] {
  const details = body.details?.length
    ? body.details
    : [{ path: "root", message: body.message }];

  return details.map((detail, index) => {
    const path = detail.path ?? detail.field ?? "root";
    const bpIndex = blueprintIndexFromPath(path);
    const byEngineId = body.blueprint_id
      ? blueprints.find((bp) => bp.blueprintId === body.blueprint_id)
      : undefined;
    const byIndex =
      bpIndex !== null && bpIndex >= 0 && bpIndex < blueprints.length
        ? blueprints[bpIndex]
        : undefined;
    const blueprint = byEngineId ?? byIndex ?? blueprints[0];

    return {
      id: `g0-${index}-${path}`,
      blueprintId: blueprint?.id ?? "",
      blueprintLabel: blueprint?.label ?? "Config",
      section: sectionFromPath(path),
      entityId: path,
      message: detail.message || body.message,
      blocking: true,
    };
  });
}

export function isG0ApiError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.status === 422 || error.status === 400) &&
    Boolean(error.body)
  );
}
