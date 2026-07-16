import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { WorkspaceSnapshot } from "@/api/session";
import { putWorkspace } from "@/api/session";
import {
  downloadConfigJson,
  generateConfig,
  importConfig,
  isG0ApiError,
  mapG0ErrorToIssues,
} from "@/api/config";
import {
  useSessionPersistence,
  type SessionSyncStatus,
} from "@/hooks/useSessionPersistence";
import {
  cloneBlueprintLabel,
  createBlueprint,
  reindexBlueprintSequence,
  renameBlueprintInList,
} from "@/lib/blueprints";
import type { Blueprint } from "@/lib/blueprints";
import {
  buildUploadedSourceFile,
  buildUploadedTargetFile,
  fileNamesInUse,
  sourceAliasesInUse,
} from "@/lib/csv/sessionFiles";
import { updateBlueprintDerivations } from "@/lib/derivations/mutations";
import {
  mappingsFromTargetColumns,
  updateBlueprintMappings,
} from "@/lib/mappings";
import { updateBlueprintPreJoinKeys } from "@/lib/preJoinKeys/mutations";
import { updateBlueprintPostFilters } from "@/lib/postFilters";
import { updateBlueprintRootPreFilters } from "@/lib/preFilters";
import {
  clonePendingSourcePreFilters,
  rewriteFilterAlias,
  withPendingSourcePreFilters,
} from "@/lib/preFilters/panels";
import { updateBlueprintJoin } from "@/lib/joins/mutations";
import { resolveSourceFile } from "@/lib/joins/scope";
import { updateBlueprintSources } from "@/lib/sources";
import { updateBlueprintTarget } from "@/lib/target";
import {
  compileWorkspaceToEngineConfig,
  formatEngineConfigJson,
  type EngineConfig,
} from "@/lib/adapter/compile";
import { scanWorkspace } from "@/lib/validation/cascade";
import {
  DEFAULT_SESSION_METADATA,
  type SessionMetadata,
} from "@/types/session";
import type { UploadedSourceFile, UploadedTargetFile } from "@/types/files";
import { cloneSourcesConfig, withRootSourceFile, withSourceIncluded } from "@/types/sources";
import { cloneFilterNodes, type FilterNode } from "@/types/filters";
import { cloneJoins, type BlueprintJoin } from "@/types/joins";
import { cloneDerivations, type BlueprintDerivation } from "@/types/derivations";
import {
  cloneMappings,
  createBlueprintMapping,
  type BlueprintMapping,
} from "@/types/mappings";
import {
  clonePreJoinKeys,
  type BlueprintPreJoinKey,
} from "@/types/preJoinKeys";
import type { ValidationIssue, ValidationReport } from "@/types/validation";
import {
  cloneTargetConfig,
  createTargetColumn,
  targetColumnsFromHeaders,
  uniqueTargetColumnName,
} from "@/types/target";

type WorkspaceContextValue = {
  metadata: SessionMetadata;
  updateMetadata: (patch: Partial<SessionMetadata>) => void;
  blueprints: Blueprint[];
  activeBlueprintId: string;
  activeBlueprint: Blueprint;
  selectBlueprint: (id: string) => void;
  addBlueprint: () => void;
  cloneBlueprint: (id: string) => void;
  renameBlueprint: (id: string, label: string) => void;
  deleteBlueprint: (id: string) => void;
  moveBlueprintUp: (id: string) => void;
  moveBlueprintDown: (id: string) => void;
  sourceFiles: UploadedSourceFile[];
  targetFiles: UploadedTargetFile[];
  uploadSourceFiles: (files: FileList) => Promise<void>;
  uploadTargetFiles: (files: FileList) => Promise<void>;
  updateSourceAlias: (id: string, alias: string) => void;
  removeSourceFile: (id: string) => void;
  removeTargetFile: (id: string) => void;
  updateTargetFileName: (fileName: string) => void;
  addTargetColumn: () => void;
  updateTargetColumn: (columnId: string, name: string) => void;
  deleteTargetColumn: (columnId: string) => void;
  loadTargetFromTemplate: (targetFileId: string) => void;
  updateRootSourceFile: (sourceFileId: string) => void;
  updateRootAlias: (alias: string) => void;
  setSourceIncluded: (sourceFileId: string, included: boolean) => void;
  updateRootPreFilters: (
    updater: (filters: FilterNode[]) => FilterNode[],
  ) => void;
  updatePendingSourcePreFilters: (
    sourceFileId: string,
    updater: (filters: FilterNode[]) => FilterNode[],
  ) => void;
  addPreJoinKey: (key: BlueprintPreJoinKey) => void;
  updatePreJoinKey: (
    keyId: string,
    patch: Partial<BlueprintPreJoinKey>,
  ) => void;
  savePreJoinKey: (key: BlueprintPreJoinKey) => void;
  deletePreJoinKey: (keyId: string) => void;
  saveJoin: (join: BlueprintJoin, joinIndex: number) => void;
  deleteJoin: (joinId: string) => void;
  updateJoinPreFilters: (
    joinId: string,
    updater: (filters: FilterNode[]) => FilterNode[],
  ) => void;
  saveDerivation: (derivation: BlueprintDerivation) => void;
  deleteDerivation: (derivationId: string) => void;
  updatePostFilters: (
    updater: (filters: FilterNode[]) => FilterNode[],
  ) => void;
  addMappingRow: () => void;
  updateMapping: (mappingId: string, patch: Partial<BlueprintMapping>) => void;
  deleteMapping: (mappingId: string) => void;
  fillMappingsFromTarget: () => void;
  validationReport: ValidationReport;
  validationIssues: ValidationIssue[];
  hasBlockingErrors: boolean;
  activeBlueprintIssues: ValidationIssue[];
  compiledConfig: EngineConfig;
  compiledConfigJson: string;
  sessionId: string | null;
  sessionStatus: SessionSyncStatus;
  sessionError: string | null;
  sessionSaveStatus: "idle" | "saving" | "saved" | "error";
  g0Issues: ValidationIssue[];
  exportError: string | null;
  isExporting: boolean;
  exportConfiguration: () => Promise<void>;
  isImporting: boolean;
  importError: string | null;
  loadConfiguration: (config: Record<string, unknown>) => Promise<void>;
  reportImportError: (message: string) => void;
  isClearingSession: boolean;
  clearSession: () => Promise<void>;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function initialBlueprints(): Blueprint[] {
  return reindexBlueprintSequence([createBlueprint("Blueprint 1")]);
}

function createInitialBlueprintState(): {
  blueprints: Blueprint[];
  activeBlueprintId: string;
} {
  const blueprints = initialBlueprints();
  return {
    blueprints,
    activeBlueprintId: blueprints[0].id,
  };
}

type WorkspaceProviderProps = {
  children: ReactNode;
  /** When false, skips API create/restore (unit tests). Default true. */
  persistSession?: boolean;
};

export function WorkspaceProvider({
  children,
  persistSession = true,
}: WorkspaceProviderProps) {
  const [metadata, setMetadata] = useState<SessionMetadata>(
    DEFAULT_SESSION_METADATA,
  );
  // Seed once so activeBlueprintId matches the blueprint in state.
  // Calling initialBlueprints() twice would mint different UUIDs and make
  // all per-blueprint updates (sources, target, filters, …) silently no-op.
  const [blueprintState] = useState(createInitialBlueprintState);
  const [blueprints, setBlueprints] = useState(blueprintState.blueprints);
  const [activeBlueprintId, setActiveBlueprintId] = useState(
    blueprintState.activeBlueprintId,
  );
  const [sourceFiles, setSourceFiles] = useState<UploadedSourceFile[]>([]);
  const [targetFiles, setTargetFiles] = useState<UploadedTargetFile[]>([]);
  const [g0Issues, setG0Issues] = useState<ValidationIssue[]>([]);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isClearingSession, setIsClearingSession] = useState(false);

  const hydrateWorkspace = useCallback((workspace: WorkspaceSnapshot) => {
    setMetadata(workspace.metadata ?? DEFAULT_SESSION_METADATA);
    setBlueprints(
      (workspace.blueprints ?? []).map((blueprint) => ({
        ...blueprint,
        pendingSourcePreFilters: blueprint.pendingSourcePreFilters ?? {},
        preJoinKeys: blueprint.preJoinKeys ?? [],
      })),
    );
    setActiveBlueprintId(
      workspace.activeBlueprintId ||
        workspace.blueprints?.[0]?.id ||
        "",
    );
    setSourceFiles(workspace.sourceFiles ?? []);
    setTargetFiles(workspace.targetFiles ?? []);
  }, []);

  const workspaceSnapshot = useMemo<WorkspaceSnapshot>(
    () => ({
      metadata,
      activeBlueprintId,
      blueprints,
      sourceFiles,
      targetFiles,
    }),
    [metadata, activeBlueprintId, blueprints, sourceFiles, targetFiles],
  );

  const {
    status: sessionStatus,
    sessionId,
    errorMessage: sessionError,
    saveStatus: sessionSaveStatus,
    beginNewSession,
  } = useSessionPersistence({
    enabled: persistSession,
    snapshot: workspaceSnapshot,
    hydrate: hydrateWorkspace,
  });

  const updateMetadata = useCallback((patch: Partial<SessionMetadata>) => {
    setMetadata((current) => ({ ...current, ...patch }));
  }, []);

  const activeBlueprint = useMemo(() => {
    const found = blueprints.find((bp) => bp.id === activeBlueprintId);
    return found ?? blueprints[0];
  }, [activeBlueprintId, blueprints]);

  const selectBlueprint = useCallback((id: string) => {
    setActiveBlueprintId(id);
  }, []);

  const addBlueprint = useCallback(() => {
    setBlueprints((current) => {
      const next = reindexBlueprintSequence([
        ...current,
        createBlueprint(`Blueprint ${current.length + 1}`),
      ]);
      const created = next[next.length - 1];
      setActiveBlueprintId(created.id);
      return next;
    });
  }, []);

  const cloneBlueprint = useCallback((id: string) => {
    setBlueprints((current) => {
      const index = current.findIndex((bp) => bp.id === id);
      if (index === -1) {
        return current;
      }
      const source = current[index];
      const duplicate = createBlueprint(cloneBlueprintLabel(source.label));
      duplicate.blueprintId = `${source.blueprintId}_copy`;
      duplicate.target = cloneTargetConfig(source.target);
      duplicate.sources = cloneSourcesConfig(source.sources);
      duplicate.rootPreFilters = cloneFilterNodes(source.rootPreFilters);
      duplicate.pendingSourcePreFilters = clonePendingSourcePreFilters(
        source.pendingSourcePreFilters,
      );
      duplicate.joins = cloneJoins(source.joins);
      duplicate.preJoinKeys = clonePreJoinKeys(source.preJoinKeys ?? []);
      duplicate.derivations = cloneDerivations(source.derivations);
      duplicate.postFilters = cloneFilterNodes(source.postFilters);
      duplicate.mappings = cloneMappings(source.mappings);

      const next = [...current];
      next.splice(index + 1, 0, duplicate);
      const reindexed = reindexBlueprintSequence(next);
      setActiveBlueprintId(duplicate.id);
      return reindexed;
    });
  }, []);

  const renameBlueprint = useCallback((id: string, label: string) => {
    setBlueprints((current) => renameBlueprintInList(current, id, label));
  }, []);

  const deleteBlueprint = useCallback((id: string) => {
    setBlueprints((current) => {
      if (current.length <= 1) {
        return current;
      }

      const index = current.findIndex((bp) => bp.id === id);
      if (index === -1) {
        return current;
      }

      const next = reindexBlueprintSequence(
        current.filter((bp) => bp.id !== id),
      );

      setActiveBlueprintId((activeId) => {
        if (activeId !== id) {
          return activeId;
        }
        const fallbackIndex = Math.min(index, next.length - 1);
        return next[fallbackIndex].id;
      });

      return next;
    });
  }, []);

  const moveBlueprint = useCallback((id: string, direction: -1 | 1) => {
    setBlueprints((current) => {
      const index = current.findIndex((bp) => bp.id === id);
      const targetIndex = index + direction;
      if (index === -1 || targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }

      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return reindexBlueprintSequence(next);
    });
  }, []);

  const moveBlueprintUp = useCallback(
    (id: string) => moveBlueprint(id, -1),
    [moveBlueprint],
  );

  const moveBlueprintDown = useCallback(
    (id: string) => moveBlueprint(id, 1),
    [moveBlueprint],
  );

  const uploadSourceFiles = useCallback(
    async (files: FileList) => {
      const incoming = Array.from(files);
      if (incoming.length === 0) {
        return;
      }

      const usedNames = fileNamesInUse(sourceFiles, targetFiles);
      const usedAliases = sourceAliasesInUse(sourceFiles);

      for (const file of incoming) {
        if (usedNames.has(file.name.toLowerCase())) {
          throw new Error(`${file.name} is already uploaded.`);
        }
      }

      const uploaded: UploadedSourceFile[] = [];
      for (const file of incoming) {
        const parsed = await buildUploadedSourceFile(file, usedAliases);
        uploaded.push(parsed);
        usedNames.add(file.name.toLowerCase());
        usedAliases.add(parsed.alias);
      }

      setSourceFiles((current) => [...current, ...uploaded]);
    },
    [sourceFiles, targetFiles],
  );

  const uploadTargetFiles = useCallback(
    async (files: FileList) => {
      const incoming = Array.from(files);
      if (incoming.length === 0) {
        return;
      }

      const usedNames = fileNamesInUse(sourceFiles, targetFiles);

      for (const file of incoming) {
        if (usedNames.has(file.name.toLowerCase())) {
          throw new Error(`${file.name} is already uploaded.`);
        }
      }

      const uploaded: UploadedTargetFile[] = [];
      for (const file of incoming) {
        const parsed = await buildUploadedTargetFile(file);
        uploaded.push(parsed);
        usedNames.add(file.name.toLowerCase());
      }

      setTargetFiles((current) => [...current, ...uploaded]);
    },
    [sourceFiles, targetFiles],
  );

  const updateSourceAlias = useCallback((id: string, alias: string) => {
    setSourceFiles((current) =>
      current.map((file) => (file.id === id ? { ...file, alias } : file)),
    );
  }, []);

  const removeSourceFile = useCallback((id: string) => {
    setSourceFiles((current) => current.filter((file) => file.id !== id));
  }, []);

  const removeTargetFile = useCallback((id: string) => {
    setTargetFiles((current) => current.filter((file) => file.id !== id));
  }, []);

  const updateTargetFileName = useCallback(
    (fileName: string) => {
      setBlueprints((current) =>
        updateBlueprintTarget(current, activeBlueprintId, (target) => ({
          ...target,
          fileName,
        })),
      );
    },
    [activeBlueprintId],
  );

  const addTargetColumn = useCallback(() => {
    setBlueprints((current) =>
      updateBlueprintTarget(current, activeBlueprintId, (target) => {
        const existingNames = new Set(
          target.columns.map((column) => column.name.trim().toLowerCase()),
        );
        const name = uniqueTargetColumnName(existingNames, "column");
        return {
          ...target,
          columns: [...target.columns, createTargetColumn(name)],
        };
      }),
    );
  }, [activeBlueprintId]);

  const updateTargetColumn = useCallback(
    (columnId: string, name: string) => {
      setBlueprints((current) =>
        updateBlueprintTarget(current, activeBlueprintId, (target) => ({
          ...target,
          columns: target.columns.map((column) =>
            column.id === columnId ? { ...column, name } : column,
          ),
        })),
      );
    },
    [activeBlueprintId],
  );

  const deleteTargetColumn = useCallback(
    (columnId: string) => {
      setBlueprints((current) =>
        updateBlueprintTarget(current, activeBlueprintId, (target) => ({
          ...target,
          columns: target.columns.filter((column) => column.id !== columnId),
        })),
      );
    },
    [activeBlueprintId],
  );

  const loadTargetFromTemplate = useCallback(
    (targetFileId: string) => {
      const template = targetFiles.find((file) => file.id === targetFileId);
      if (!template) {
        return;
      }

      setBlueprints((current) =>
        updateBlueprintTarget(current, activeBlueprintId, (target) => ({
          fileName: target.fileName.trim() || template.fileName,
          columns: targetColumnsFromHeaders(
            template.columns.map((column) => column.name),
          ),
        })),
      );
    },
    [activeBlueprintId, targetFiles],
  );

  const updateRootSourceFile = useCallback(
    (sourceFileId: string) => {
      const file = sourceFiles.find((entry) => entry.id === sourceFileId);
      if (!file) {
        return;
      }

      setBlueprints((current) =>
        updateBlueprintSources(current, activeBlueprintId, (sources) =>
          withRootSourceFile(sources, file.id, file.alias),
        ),
      );
    },
    [activeBlueprintId, sourceFiles],
  );

  const updateRootAlias = useCallback(
    (alias: string) => {
      setBlueprints((current) =>
        updateBlueprintSources(current, activeBlueprintId, (sources) => ({
          ...sources,
          rootAlias: alias,
        })),
      );
    },
    [activeBlueprintId],
  );

  const setSourceIncluded = useCallback(
    (sourceFileId: string, included: boolean) => {
      setBlueprints((current) =>
        current.map((blueprint) => {
          if (blueprint.id !== activeBlueprintId) {
            return blueprint;
          }
          const sources = withSourceIncluded(
            blueprint.sources,
            sourceFileId,
            included,
          );
          let pending = blueprint.pendingSourcePreFilters ?? {};
          if (!included) {
            pending = withPendingSourcePreFilters(pending, sourceFileId, []);
          }
          return {
            ...blueprint,
            sources,
            pendingSourcePreFilters: pending,
          };
        }),
      );
    },
    [activeBlueprintId],
  );

  const updateRootPreFilters = useCallback(
    (updater: (filters: FilterNode[]) => FilterNode[]) => {
      setBlueprints((current) =>
        updateBlueprintRootPreFilters(current, activeBlueprintId, updater),
      );
    },
    [activeBlueprintId],
  );

  const updatePendingSourcePreFilters = useCallback(
    (
      sourceFileId: string,
      updater: (filters: FilterNode[]) => FilterNode[],
    ) => {
      setBlueprints((current) =>
        current.map((blueprint) => {
          if (blueprint.id !== activeBlueprintId) {
            return blueprint;
          }
          const pending = blueprint.pendingSourcePreFilters ?? {};
          const currentFilters = pending[sourceFileId] ?? [];
          return {
            ...blueprint,
            pendingSourcePreFilters: withPendingSourcePreFilters(
              pending,
              sourceFileId,
              updater(currentFilters),
            ),
          };
        }),
      );
    },
    [activeBlueprintId],
  );

  const saveJoin = useCallback(
    (join: BlueprintJoin, joinIndex: number) => {
      setBlueprints((current) =>
        current.map((blueprint) => {
          if (blueprint.id !== activeBlueprintId) {
            return blueprint;
          }

          const pending = blueprint.pendingSourcePreFilters ?? {};
          const pendingFilters = pending[join.sourceFileId] ?? [];
          const file = resolveSourceFile(sourceFiles, join.sourceFileId);
          const sessionAlias = file?.alias.trim() ?? "";
          const joinAlias = join.alias.trim();

          let nextJoin = join;
          if (
            join.preFilters.length === 0 &&
            pendingFilters.length > 0
          ) {
            nextJoin = {
              ...join,
              preFilters: rewriteFilterAlias(
                pendingFilters,
                sessionAlias,
                joinAlias,
              ),
            };
          }

          const joins = [...blueprint.joins];
          const existingIndex = joins.findIndex((entry) => entry.id === nextJoin.id);

          if (existingIndex >= 0) {
            joins[existingIndex] = nextJoin;
          } else if (joinIndex >= 0 && joinIndex <= joins.length) {
            joins.splice(joinIndex, 0, nextJoin);
          } else {
            joins.push(nextJoin);
          }

          return {
            ...blueprint,
            joins,
            sources: withSourceIncluded(
              blueprint.sources,
              nextJoin.sourceFileId,
              true,
            ),
            pendingSourcePreFilters: withPendingSourcePreFilters(
              pending,
              nextJoin.sourceFileId,
              [],
            ),
          };
        }),
      );
    },
    [activeBlueprintId, sourceFiles],
  );

  const deleteJoin = useCallback(
    (joinId: string) => {
      setBlueprints((current) =>
        current.map((blueprint) => {
          if (blueprint.id !== activeBlueprintId) {
            return blueprint;
          }
          const removed = blueprint.joins.find((join) => join.id === joinId);
          if (!removed) {
            return blueprint;
          }
          const joins = blueprint.joins.filter((join) => join.id !== joinId);
          const pending = blueprint.pendingSourcePreFilters ?? {};
          const file = resolveSourceFile(sourceFiles, removed.sourceFileId);
          const sessionAlias = file?.alias.trim() ?? "";
          const preserved =
            removed.preFilters.length > 0
              ? rewriteFilterAlias(
                  removed.preFilters,
                  removed.alias.trim(),
                  sessionAlias || removed.alias.trim(),
                )
              : [];

          return {
            ...blueprint,
            joins,
            pendingSourcePreFilters: withPendingSourcePreFilters(
              pending,
              removed.sourceFileId,
              preserved,
            ),
          };
        }),
      );
    },
    [activeBlueprintId, sourceFiles],
  );

  const updateJoinPreFilters = useCallback(
    (joinId: string, updater: (filters: FilterNode[]) => FilterNode[]) => {
      setBlueprints((current) =>
        updateBlueprintJoin(current, activeBlueprintId, joinId, (join) => ({
          ...join,
          preFilters: updater(join.preFilters),
        })),
      );
    },
    [activeBlueprintId],
  );

  const saveDerivation = useCallback(
    (derivation: BlueprintDerivation) => {
      setBlueprints((current) =>
        updateBlueprintDerivations(current, activeBlueprintId, (derivations) => {
          const index = derivations.findIndex(
            (entry) => entry.id === derivation.id,
          );
          if (index >= 0) {
            const next = [...derivations];
            next[index] = derivation;
            return next;
          }
          return [...derivations, derivation];
        }),
      );
    },
    [activeBlueprintId],
  );

  const deleteDerivation = useCallback(
    (derivationId: string) => {
      setBlueprints((current) =>
        updateBlueprintDerivations(current, activeBlueprintId, (derivations) =>
          derivations.filter((derivation) => derivation.id !== derivationId),
        ),
      );
    },
    [activeBlueprintId],
  );

  const addPreJoinKey = useCallback(
    (key: BlueprintPreJoinKey) => {
      setBlueprints((current) =>
        updateBlueprintPreJoinKeys(current, activeBlueprintId, (keys) => [
          ...keys,
          key,
        ]),
      );
    },
    [activeBlueprintId],
  );

  const updatePreJoinKey = useCallback(
    (keyId: string, patch: Partial<BlueprintPreJoinKey>) => {
      setBlueprints((current) =>
        updateBlueprintPreJoinKeys(current, activeBlueprintId, (keys) =>
          keys.map((key) => (key.id === keyId ? { ...key, ...patch } : key)),
        ),
      );
    },
    [activeBlueprintId],
  );

  const savePreJoinKey = useCallback(
    (key: BlueprintPreJoinKey) => {
      setBlueprints((current) =>
        updateBlueprintPreJoinKeys(current, activeBlueprintId, (keys) => {
          const index = keys.findIndex((entry) => entry.id === key.id);
          if (index >= 0) {
            const next = [...keys];
            next[index] = key;
            return next;
          }
          return [...keys, key];
        }),
      );
    },
    [activeBlueprintId],
  );

  const deletePreJoinKey = useCallback(
    (keyId: string) => {
      setBlueprints((current) =>
        updateBlueprintPreJoinKeys(current, activeBlueprintId, (keys) =>
          keys.filter((key) => key.id !== keyId),
        ),
      );
    },
    [activeBlueprintId],
  );

  const updatePostFilters = useCallback(
    (updater: (filters: FilterNode[]) => FilterNode[]) => {
      setBlueprints((current) =>
        updateBlueprintPostFilters(current, activeBlueprintId, updater),
      );
    },
    [activeBlueprintId],
  );

  const addMappingRow = useCallback(() => {
    setBlueprints((current) =>
      updateBlueprintMappings(current, activeBlueprintId, (mappings) => [
        ...mappings,
        createBlueprintMapping(),
      ]),
    );
  }, [activeBlueprintId]);

  const updateMapping = useCallback(
    (mappingId: string, patch: Partial<BlueprintMapping>) => {
      setBlueprints((current) =>
        updateBlueprintMappings(current, activeBlueprintId, (mappings) =>
          mappings.map((mapping) =>
            mapping.id === mappingId ? { ...mapping, ...patch } : mapping,
          ),
        ),
      );
    },
    [activeBlueprintId],
  );

  const deleteMapping = useCallback(
    (mappingId: string) => {
      setBlueprints((current) =>
        updateBlueprintMappings(current, activeBlueprintId, (mappings) =>
          mappings.filter((mapping) => mapping.id !== mappingId),
        ),
      );
    },
    [activeBlueprintId],
  );

  const fillMappingsFromTarget = useCallback(() => {
    setBlueprints((current) =>
      updateBlueprintMappings(current, activeBlueprintId, (mappings) => {
        const blueprint = current.find((entry) => entry.id === activeBlueprintId);
        const targetNames =
          blueprint?.target.columns.map((column) => column.name) ?? [];
        return mappingsFromTargetColumns(mappings, targetNames);
      }),
    );
  }, [activeBlueprintId]);

  const validationReport = useMemo(
    () => scanWorkspace(blueprints, sourceFiles),
    [blueprints, sourceFiles],
  );

  const activeBlueprintIssues = useMemo(
    () =>
      [
        ...validationReport.issues.filter(
          (issue) => issue.blueprintId === activeBlueprintId,
        ),
        ...g0Issues.filter((issue) => issue.blueprintId === activeBlueprintId),
      ],
    [activeBlueprintId, validationReport.issues, g0Issues],
  );

  const compiledConfig = useMemo(
    () =>
      compileWorkspaceToEngineConfig({
        metadata,
        blueprints,
        sourceFiles,
      }),
    [metadata, blueprints, sourceFiles],
  );

  const compiledConfigJson = useMemo(
    () => formatEngineConfigJson(compiledConfig),
    [compiledConfig],
  );

  const exportConfiguration = useCallback(async () => {
    if (!sessionId) {
      setExportError("No session — wait for the API connection, then retry.");
      return;
    }
    if (validationReport.blockingCount > 0) {
      setExportError(
        `Resolve ${validationReport.blockingCount} blocking error(s) before export.`,
      );
      return;
    }

    setIsExporting(true);
    setExportError(null);
    setG0Issues([]);

    try {
      // Flush latest workspace so BE generate matches the UI.
      await putWorkspace(sessionId, workspaceSnapshot);
      const { config } = await generateConfig(sessionId);
      downloadConfigJson(config);
    } catch (error) {
      if (isG0ApiError(error) && error.body) {
        setExportError(error.body.message);
        setG0Issues(
          mapG0ErrorToIssues(
            error.body,
            blueprints.map((bp) => ({
              id: bp.id,
              label: bp.label,
              blueprintId: bp.blueprintId,
            })),
          ),
        );
      } else {
        setExportError(
          error instanceof Error ? error.message : "Export failed",
        );
      }
    } finally {
      setIsExporting(false);
    }
  }, [
    sessionId,
    validationReport.blockingCount,
    workspaceSnapshot,
    blueprints,
  ]);

  const loadConfiguration = useCallback(
    async (config: Record<string, unknown>) => {
      if (!sessionId) {
        setImportError("No session — wait for the API connection, then retry.");
        return;
      }

      setIsImporting(true);
      setImportError(null);
      setExportError(null);
      setG0Issues([]);

      try {
        const result = await importConfig(sessionId, config);
        hydrateWorkspace(result.workspace);
      } catch (error) {
        if (isG0ApiError(error) && error.body) {
          setImportError(error.body.message);
          setG0Issues(
            mapG0ErrorToIssues(error.body, [
              { id: "", label: "Import", blueprintId: "" },
            ]),
          );
        } else {
          setImportError(
            error instanceof Error ? error.message : "Import failed",
          );
        }
      } finally {
        setIsImporting(false);
      }
    },
    [sessionId, hydrateWorkspace],
  );

  const reportImportError = useCallback((message: string) => {
    setImportError(message);
    setG0Issues([]);
  }, []);

  const clearSession = useCallback(async () => {
    const confirmed = window.confirm(
      "Clear this session? Uploads, blueprints, and edits will be discarded. This cannot be undone.",
    );
    if (!confirmed) {
      return;
    }

    setIsClearingSession(true);
    setImportError(null);
    setExportError(null);
    setG0Issues([]);

    const resetLocal = () => {
      const initial = createInitialBlueprintState();
      setMetadata(DEFAULT_SESSION_METADATA);
      setBlueprints(initial.blueprints);
      setActiveBlueprintId(initial.activeBlueprintId);
      setSourceFiles([]);
      setTargetFiles([]);
    };

    try {
      if (persistSession) {
        await beginNewSession(resetLocal);
      } else {
        resetLocal();
      }
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : "Could not start a new session",
      );
    } finally {
      setIsClearingSession(false);
    }
  }, [persistSession, beginNewSession]);

  const value = useMemo(
    () => ({
      metadata,
      updateMetadata,
      blueprints,
      activeBlueprintId,
      activeBlueprint,
      selectBlueprint,
      addBlueprint,
      cloneBlueprint,
      renameBlueprint,
      deleteBlueprint,
      moveBlueprintUp,
      moveBlueprintDown,
      sourceFiles,
      targetFiles,
      uploadSourceFiles,
      uploadTargetFiles,
      updateSourceAlias,
      removeSourceFile,
      removeTargetFile,
      updateTargetFileName,
      addTargetColumn,
      updateTargetColumn,
      deleteTargetColumn,
      loadTargetFromTemplate,
      updateRootSourceFile,
      updateRootAlias,
      setSourceIncluded,
      updateRootPreFilters,
      updatePendingSourcePreFilters,
      addPreJoinKey,
      updatePreJoinKey,
      savePreJoinKey,
      deletePreJoinKey,
      saveJoin,
      deleteJoin,
      updateJoinPreFilters,
      saveDerivation,
      deleteDerivation,
      updatePostFilters,
      addMappingRow,
      updateMapping,
      deleteMapping,
      fillMappingsFromTarget,
      validationReport,
      validationIssues: [...validationReport.issues, ...g0Issues],
      hasBlockingErrors: validationReport.blockingCount > 0,
      activeBlueprintIssues,
      compiledConfig,
      compiledConfigJson,
      sessionId,
      sessionStatus,
      sessionError,
      sessionSaveStatus,
      g0Issues,
      exportError,
      isExporting,
      exportConfiguration,
      isImporting,
      importError,
      loadConfiguration,
      reportImportError,
      isClearingSession,
      clearSession,
    }),
    [
      metadata,
      updateMetadata,
      blueprints,
      activeBlueprintId,
      activeBlueprint,
      selectBlueprint,
      addBlueprint,
      cloneBlueprint,
      renameBlueprint,
      deleteBlueprint,
      moveBlueprintUp,
      moveBlueprintDown,
      sourceFiles,
      targetFiles,
      uploadSourceFiles,
      uploadTargetFiles,
      updateSourceAlias,
      removeSourceFile,
      removeTargetFile,
      updateTargetFileName,
      addTargetColumn,
      updateTargetColumn,
      deleteTargetColumn,
      loadTargetFromTemplate,
      updateRootSourceFile,
      updateRootAlias,
      setSourceIncluded,
      updateRootPreFilters,
      updatePendingSourcePreFilters,
      addPreJoinKey,
      updatePreJoinKey,
      savePreJoinKey,
      deletePreJoinKey,
      saveJoin,
      deleteJoin,
      updateJoinPreFilters,
      saveDerivation,
      deleteDerivation,
      updatePostFilters,
      addMappingRow,
      updateMapping,
      deleteMapping,
      fillMappingsFromTarget,
      validationReport,
      activeBlueprintIssues,
      compiledConfig,
      compiledConfigJson,
      sessionId,
      sessionStatus,
      sessionError,
      sessionSaveStatus,
      g0Issues,
      exportError,
      isExporting,
      exportConfiguration,
      isImporting,
      importError,
      loadConfiguration,
      reportImportError,
      isClearingSession,
      clearSession,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return context;
}
