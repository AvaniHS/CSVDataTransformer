import type { FilterGroup, FilterNode } from "@/types/filters";

export function updateFilterNode(
  nodes: FilterNode[],
  nodeId: string,
  updater: (node: FilterNode) => FilterNode,
): FilterNode[] {
  return nodes.map((node) => {
    if (node.id === nodeId) {
      return updater(node);
    }
    if (node.kind === "group") {
      return {
        ...node,
        conditions: updateFilterNode(node.conditions, nodeId, updater),
      };
    }
    return node;
  });
}

export function removeFilterNode(
  nodes: FilterNode[],
  nodeId: string,
): FilterNode[] {
  return nodes
    .filter((node) => node.id !== nodeId)
    .map((node) => {
      if (node.kind === "group") {
        return {
          ...node,
          conditions: removeFilterNode(node.conditions, nodeId),
        };
      }
      return node;
    });
}

export function addChildToGroup(
  nodes: FilterNode[],
  groupId: string,
  child: FilterNode,
): FilterNode[] {
  return nodes.map((node) => {
    if (node.id === groupId && node.kind === "group") {
      return {
        ...node,
        conditions: [...node.conditions, child],
      };
    }
    if (node.kind === "group") {
      return {
        ...node,
        conditions: addChildToGroup(node.conditions, groupId, child),
      };
    }
    return node;
  });
}

export function appendFilterNode(
  nodes: FilterNode[],
  child: FilterNode,
): FilterNode[] {
  return [...nodes, child];
}

export function isFilterGroup(node: FilterNode): node is FilterGroup {
  return node.kind === "group";
}
