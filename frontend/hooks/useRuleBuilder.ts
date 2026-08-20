"use client";

import { useCallback, useMemo } from "react";
import {
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type OnBeforeDelete,
} from "@xyflow/react";

import { getLayoutedElements } from "@/lib/dagre-layout";
import type { ConditionTreeNode } from "@/types/rule-builder";

export const ROOT_NODE_ID = "root";

export type RuleBuilderNodeKind = "AND" | "OR" | "LEAF";

/** Data payload carried by every rule-builder canvas node. */
export interface RuleBuilderNodeData extends Record<string, unknown> {
  /** Only present on leaf nodes: the selected condition type's slug. */
  conditionType?: string;
  /** Only present on leaf nodes: the condition-type-specific parameters. */
  params?: Record<string, unknown>;
}

export type RuleBuilderNode = Node<RuleBuilderNodeData>;

function nodeKindToType(kind: RuleBuilderNodeKind): string {
  if (kind === "AND") return "andNode";
  if (kind === "OR") return "orNode";
  return "leafNode";
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `node-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

function createNode(kind: RuleBuilderNodeKind, id: string): RuleBuilderNode {
  return {
    id,
    type: nodeKindToType(kind),
    data: kind === "LEAF" ? { conditionType: "", params: {} } : {},
    position: { x: 0, y: 0 },
  };
}

function createRootNode(kind: "AND" | "OR" = "AND"): RuleBuilderNode {
  return createNode(kind, ROOT_NODE_ID);
}

/** All descendant node ids of `nodeId` (not including `nodeId` itself). */
function getDescendantIds(nodeId: string, edges: Edge[]): string[] {
  const collected: string[] = [];
  const toVisit = [nodeId];
  while (toVisit.length > 0) {
    const current = toVisit.pop() as string;
    const children = edges.filter((edge) => edge.source === current).map((edge) => edge.target);
    collected.push(...children);
    toVisit.push(...children);
  }
  return collected;
}

/**
 * Recursively serialize the subtree rooted at `nodeId` into the
 * condition_tree JSON shape `backend/app/services/evaluator.py` expects.
 */
function buildConditionTreeNode(
  nodeId: string,
  nodes: RuleBuilderNode[],
  edges: Edge[],
): ConditionTreeNode {
  const node = nodes.find((candidate) => candidate.id === nodeId);
  if (!node) {
    throw new Error(`buildConditionTreeNode: node "${nodeId}" not found`);
  }

  if (node.type === "leafNode") {
    return {
      type: "LEAF",
      conditionType: node.data.conditionType ?? "",
      params: node.data.params ?? {},
    };
  }

  const operator = node.type === "orNode" ? "OR" : "AND";
  const childIds = edges.filter((edge) => edge.source === nodeId).map((edge) => edge.target);
  return {
    type: operator,
    children: childIds.map((childId) => buildConditionTreeNode(childId, nodes, edges)),
  };
}

/** Flatten a condition_tree into canvas nodes/edges, rooted at `ROOT_NODE_ID`. */
function flattenConditionTree(
  tree: ConditionTreeNode,
): { nodes: RuleBuilderNode[]; edges: Edge[] } {
  const nodes: RuleBuilderNode[] = [];
  const edges: Edge[] = [];

  function visit(node: ConditionTreeNode, id: string): void {
    if (node.type === "LEAF") {
      nodes.push({
        id,
        type: "leafNode",
        data: { conditionType: node.conditionType, params: node.params },
        position: { x: 0, y: 0 },
      });
      return;
    }

    nodes.push({
      id,
      type: node.type === "OR" ? "orNode" : "andNode",
      data: {},
      position: { x: 0, y: 0 },
    });

    for (const child of node.children) {
      const childId = makeId();
      edges.push({ id: `${id}->${childId}`, source: id, target: childId });
      visit(child, childId);
    }
  }

  visit(tree, ROOT_NODE_ID);
  return { nodes, edges };
}

export interface UseRuleBuilderResult {
  nodes: RuleBuilderNode[];
  edges: Edge[];
  onNodesChange: ReturnType<typeof useNodesState<RuleBuilderNode>>[2];
  onEdgesChange: ReturnType<typeof useEdgesState<Edge>>[2];
  rootId: string;
  /** Add a new AND/OR/LEAF child node to `parentId`, then re-run Dagre layout. */
  addChild: (parentId: string, kind: RuleBuilderNodeKind) => void;
  /** Merge `data` into a leaf node's stored condition type/params (no relayout — editing a form should not move nodes). */
  updateLeafData: (nodeId: string, data: Partial<RuleBuilderNodeData>) => void;
  /**
   * React Flow's `onBeforeDelete` hook (wire directly to `<ReactFlow onBeforeDelete>`).
   *
   * Guards deletion of the root node (always refused), confirms with the
   * user before removing a non-leaf node that has children (since that
   * cascades into removing the whole subtree), then performs the removal
   * and Dagre relayout itself and returns `false` — telling React Flow not
   * to also apply its own default removal on top of the state this already
   * replaced.
   */
  onBeforeDelete: OnBeforeDelete<RuleBuilderNode, Edge>;
  /** Serialize the current canvas tree to the condition_tree JSON format. */
  serializeTree: () => ConditionTreeNode;
  /** Replace the entire canvas with the reconstruction of `tree`, then re-run Dagre layout. */
  loadTree: (tree: ConditionTreeNode) => void;
}

/**
 * Owns the React Flow node/edge state for the rule builder canvas: the
 * AND/OR/leaf tree structure, add/remove operations (each followed by a
 * Dagre relayout), the `onBeforeDelete` confirmation+subtree-removal guard,
 * and serialization to/from the condition_tree JSON format.
 */
export function useRuleBuilder(): UseRuleBuilderResult {
  const [nodes, setNodes, onNodesChange] = useNodesState<RuleBuilderNode>([createRootNode()]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const relayout = useCallback(
    (nextNodes: RuleBuilderNode[], nextEdges: Edge[]) => {
      const layouted = getLayoutedElements(nextNodes, nextEdges);
      setNodes(layouted.nodes);
      setEdges(layouted.edges);
    },
    [setNodes, setEdges],
  );

  const addChild = useCallback(
    (parentId: string, kind: RuleBuilderNodeKind) => {
      const newNode = createNode(kind, makeId());
      const newEdge: Edge = {
        id: `${parentId}->${newNode.id}`,
        source: parentId,
        target: newNode.id,
      };
      relayout([...nodes, newNode], [...edges, newEdge]);
    },
    [nodes, edges, relayout],
  );

  const updateLeafData = useCallback(
    (nodeId: string, data: Partial<RuleBuilderNodeData>) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === nodeId ? { ...node, data: { ...node.data, ...data } } : node,
        ),
      );
    },
    [setNodes],
  );

  const onBeforeDelete: OnBeforeDelete<RuleBuilderNode, Edge> = useCallback(
    async ({ nodes: requestedNodes }) => {
      const targets = requestedNodes.filter((node) => node.id !== ROOT_NODE_ID);
      if (targets.length === 0) {
        // Either nothing was requested, or only the root was — the root can
        // never be deleted (the tree must always have a root operator node).
        return false;
      }

      const hasNonLeafWithChildren = targets.some(
        (node) => node.type !== "leafNode" && getDescendantIds(node.id, edges).length > 0,
      );
      if (hasNonLeafWithChildren) {
        const confirmed = window.confirm(
          "Deleting this node will also delete all of its child nodes. Continue?",
        );
        if (!confirmed) {
          return false;
        }
      }

      const idsToRemove = new Set<string>();
      for (const node of targets) {
        idsToRemove.add(node.id);
        for (const descendantId of getDescendantIds(node.id, edges)) {
          idsToRemove.add(descendantId);
        }
      }

      const nextNodes = nodes.filter((node) => !idsToRemove.has(node.id));
      const nextEdges = edges.filter(
        (edge) => !idsToRemove.has(edge.source) && !idsToRemove.has(edge.target),
      );
      relayout(nextNodes, nextEdges);

      // We already applied the removal (with relayout) ourselves above, so
      // tell React Flow to skip its own default removal — returning the
      // original requested set here would double-apply against state that
      // has already moved on.
      return false;
    },
    [nodes, edges, relayout],
  );

  const serializeTree = useCallback(
    () => buildConditionTreeNode(ROOT_NODE_ID, nodes, edges),
    [nodes, edges],
  );

  const loadTree = useCallback(
    (tree: ConditionTreeNode) => {
      const flattened = flattenConditionTree(tree);
      relayout(flattened.nodes, flattened.edges);
    },
    [relayout],
  );

  return useMemo(
    () => ({
      nodes,
      edges,
      onNodesChange,
      onEdgesChange,
      rootId: ROOT_NODE_ID,
      addChild,
      updateLeafData,
      onBeforeDelete,
      serializeTree,
      loadTree,
    }),
    [
      nodes,
      edges,
      onNodesChange,
      onEdgesChange,
      addChild,
      updateLeafData,
      onBeforeDelete,
      serializeTree,
      loadTree,
    ],
  );
}
