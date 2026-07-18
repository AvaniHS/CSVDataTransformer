/** Session + workspace persistence API. */

import { apiRequest } from "@/api/client";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile, UploadedTargetFile } from "@/types/files";
import type { SessionMetadata } from "@/types/session";

export const SESSION_STORAGE_KEY = "config_ui_session_id";

export type WorkspaceSnapshot = {
  metadata: SessionMetadata;
  activeBlueprintId: string;
  blueprints: Blueprint[];
  sourceFiles: UploadedSourceFile[];
  targetFiles: UploadedTargetFile[];
};

export type SessionResponse = {
  sessionId: string;
  workspace: WorkspaceSnapshot | null;
};

export type CreateSessionResponse = {
  sessionId: string;
};

export async function createSession(): Promise<CreateSessionResponse> {
  return apiRequest<CreateSessionResponse>("/session", { method: "POST" });
}

export async function getSession(sessionId: string): Promise<SessionResponse> {
  return apiRequest<SessionResponse>(`/session/${sessionId}`);
}

export async function putWorkspace(
  sessionId: string,
  workspace: WorkspaceSnapshot,
): Promise<SessionResponse> {
  return apiRequest<SessionResponse>(`/session/${sessionId}/workspace`, {
    method: "PUT",
    body: JSON.stringify(workspace),
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await apiRequest<void>(`/session/${sessionId}`, { method: "DELETE" });
}

export function readStoredSessionId(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeSessionId(sessionId: string): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  } catch {
    // Ignore quota / private-mode failures — session still works in-memory.
  }
}

export function clearStoredSessionId(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // no-op
  }
}
