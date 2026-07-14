/** Root config metadata — maps to engine JSON top-level keys (§4). */

export type SessionMetadata = {
  migrationId: string;
  clientId: string;
  version: string;
};

export const DEFAULT_SESSION_METADATA: SessionMetadata = {
  migrationId: "mig_new_config",
  clientId: "client_demo",
  version: "1.0.0",
};
