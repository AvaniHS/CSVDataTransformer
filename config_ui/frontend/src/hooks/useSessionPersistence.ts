/** Bootstrap session create/restore and debounced workspace save. */

import { useCallback, useEffect, useRef, useState } from "react";

import {
  clearStoredSessionId,
  createSession,
  deleteSession,
  getSession,
  putWorkspace,
  readStoredSessionId,
  storeSessionId,
  type WorkspaceSnapshot,
} from "@/api/session";
import { ApiError } from "@/api/client";

export type SessionSyncStatus = "loading" | "ready" | "error";

type UseSessionPersistenceArgs = {
  enabled: boolean;
  snapshot: WorkspaceSnapshot;
  hydrate: (workspace: WorkspaceSnapshot) => void;
};

type UseSessionPersistenceResult = {
  status: SessionSyncStatus;
  sessionId: string | null;
  errorMessage: string | null;
  saveStatus: "idle" | "saving" | "saved" | "error";
  /**
   * Delete current BE session (if any), mint a new one, update localStorage.
   * Calls `resetLocal` while persistence is paused so the new session is not
   * polluted with the previous workspace snapshot.
   */
  beginNewSession: (resetLocal: () => void) => Promise<string>;
};

const SAVE_DEBOUNCE_MS = 500;

export function useSessionPersistence({
  enabled,
  snapshot,
  hydrate,
}: UseSessionPersistenceArgs): UseSessionPersistenceResult {
  const [status, setStatus] = useState<SessionSyncStatus>(
    enabled ? "loading" : "ready",
  );
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");

  const readyToPersist = useRef(false);
  const hydrateRef = useRef(hydrate);
  hydrateRef.current = hydrate;
  const sessionIdRef = useRef<string | null>(null);
  sessionIdRef.current = sessionId;

  useEffect(() => {
    if (!enabled) {
      setStatus("ready");
      return;
    }

    let cancelled = false;

    async function bootstrap() {
      try {
        const stored = readStoredSessionId();
        if (stored) {
          try {
            const existing = await getSession(stored);
            if (cancelled) {
              return;
            }
            setSessionId(existing.sessionId);
            if (existing.workspace) {
              hydrateRef.current(existing.workspace);
            }
            readyToPersist.current = true;
            setStatus("ready");
            return;
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
              clearStoredSessionId();
            } else {
              throw error;
            }
          }
        }

        const created = await createSession();
        if (cancelled) {
          return;
        }
        storeSessionId(created.sessionId);
        setSessionId(created.sessionId);
        readyToPersist.current = true;
        setStatus("ready");
      } catch (error) {
        if (cancelled) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : "Could not connect to config UI API";
        setErrorMessage(message);
        setStatus("error");
        // Allow local editing even if persistence is down.
        readyToPersist.current = false;
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const beginNewSession = useCallback(async (resetLocal: () => void) => {
    readyToPersist.current = false;
    const previousId = sessionIdRef.current;
    if (previousId) {
      try {
        await deleteSession(previousId);
      } catch {
        // Fail open — client still moves to a fresh session (§5.5).
      }
    }
    clearStoredSessionId();
    const created = await createSession();
    storeSessionId(created.sessionId);
    resetLocal();
    setSessionId(created.sessionId);
    setErrorMessage(null);
    setSaveStatus("idle");
    setStatus("ready");
    readyToPersist.current = true;
    return created.sessionId;
  }, []);

  useEffect(() => {
    if (!enabled || status !== "ready" || !sessionId || !readyToPersist.current) {
      return;
    }

    setSaveStatus("saving");
    const timer = window.setTimeout(() => {
      void putWorkspace(sessionId, snapshot)
        .then(() => {
          setSaveStatus("saved");
        })
        .catch((error: unknown) => {
          setSaveStatus("error");
          setErrorMessage(
            error instanceof Error ? error.message : "Failed to save session",
          );
        });
    }, SAVE_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [enabled, status, sessionId, snapshot]);

  return {
    status,
    sessionId,
    errorMessage,
    saveStatus,
    beginNewSession,
  };
}
