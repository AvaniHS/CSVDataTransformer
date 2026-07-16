import type { Blueprint } from "@/lib/blueprints";
import { resolveSourceFile } from "@/lib/joins/scope";
import type { UploadedSourceFile } from "@/types/files";
import {
  cloneFilterNodes,
  type FilterNode,
} from "@/types/filters";
import type { BlueprintJoin } from "@/types/joins";

export type PreFilterSourcePanel = {
  /** Stable key for React lists. */
  key: string;
  kind: "root" | "additional";
  sourceFileId: string;
  fileName: string;
  /** Alias used for column pickers and filter refs. */
  alias: string;
  filters: FilterNode[];
  /** Join that owns these filters when present. */
  join: BlueprintJoin | null;
  /** True when filters live in pending storage until a join is created. */
  pendingJoin: boolean;
};

/** Ordered blueprint sources for pre-filter UI: root first, then other included. */
export function listPreFilterSourcePanels(
  blueprint: Blueprint,
  sourceFiles: UploadedSourceFile[],
): PreFilterSourcePanel[] {
  const panels: PreFilterSourcePanel[] = [];
  const rootId = blueprint.sources.rootSourceFileId;
  const rootAlias = blueprint.sources.rootAlias.trim();
  const pending = blueprint.pendingSourcePreFilters ?? {};

  if (rootId) {
    const rootFile = resolveSourceFile(sourceFiles, rootId);
    panels.push({
      key: `root:${rootId}`,
      kind: "root",
      sourceFileId: rootId,
      fileName: rootFile?.fileName ?? "Root source",
      alias: rootAlias,
      filters: blueprint.rootPreFilters,
      join: null,
      pendingJoin: false,
    });
  }

  for (const sourceFileId of blueprint.sources.includedSourceFileIds) {
    if (sourceFileId === rootId) {
      continue;
    }

    const file = resolveSourceFile(sourceFiles, sourceFileId);
    const join =
      blueprint.joins.find((entry) => entry.sourceFileId === sourceFileId) ??
      null;
    const sessionAlias = file?.alias.trim() ?? "";
    const alias = join?.alias.trim() || sessionAlias;

    panels.push({
      key: `source:${sourceFileId}`,
      kind: "additional",
      sourceFileId,
      fileName: file?.fileName ?? "Source file",
      alias,
      filters: join
        ? join.preFilters
        : cloneFilterNodes(pending[sourceFileId] ?? []),
      join,
      pendingJoin: !join,
    });
  }

  return panels;
}

/** Rewrite `fromAlias.column` → `toAlias.column` in filter trees (and expressions). */
export function rewriteFilterAlias(
  nodes: FilterNode[],
  fromAlias: string,
  toAlias: string,
): FilterNode[] {
  const from = fromAlias.trim();
  const to = toAlias.trim();
  if (!from || !to || from === to) {
    return cloneFilterNodes(nodes);
  }

  const prefix = `${from}.`;
  const replacement = `${to}.`;

  const rewriteText = (value: string): string =>
    value.replaceAll(prefix, replacement);

  const walk = (node: FilterNode): FilterNode => {
    if (node.kind === "predicate") {
      return {
        ...node,
        left: rewriteText(node.left),
        right:
          node.rightType === "column" ? rewriteText(node.right) : node.right,
      };
    }
    if (node.kind === "expression") {
      return { ...node, value: rewriteText(node.value) };
    }
    return {
      ...node,
      conditions: node.conditions.map(walk),
    };
  };

  return nodes.map(walk);
}

export function clonePendingSourcePreFilters(
  pending: Record<string, FilterNode[]> | undefined,
): Record<string, FilterNode[]> {
  const result: Record<string, FilterNode[]> = {};
  for (const [fileId, filters] of Object.entries(pending ?? {})) {
    result[fileId] = cloneFilterNodes(filters);
  }
  return result;
}

export function withPendingSourcePreFilters(
  pending: Record<string, FilterNode[]>,
  sourceFileId: string,
  filters: FilterNode[],
): Record<string, FilterNode[]> {
  const next = { ...pending };
  if (filters.length === 0) {
    delete next[sourceFileId];
  } else {
    next[sourceFileId] = filters;
  }
  return next;
}
