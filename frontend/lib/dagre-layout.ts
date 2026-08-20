/**
 * Dagre auto-layout helper for the rule builder canvas.
 *
 * React Flow v12's Dagre integration is a *static* layout — see
 * requirements.md #28 / #7 (design log): it must be re-run manually every
 * time the node/edge set changes structurally (a node is added or removed).
 * `useRuleBuilder` calls `getLayoutedElements` after every `addChild` and
 * every confirmed deletion.
 *
 * Node dimensions are fixed estimates per node type (rather than measured
 * DOM sizes) so layout can run synchronously, before the nodes have ever
 * been mounted — this matters for `loadTree` reconstructing an existing
 * rule's canvas from scratch. `leafNode` gets a taller/wider box because it
 * renders a `ConditionForm` (dropdown + parameter inputs) inline.
 */
import dagre from "@dagrejs/dagre";
import type { Edge, Node } from "@xyflow/react";

const NODE_DIMENSIONS: Record<string, { width: number; height: number }> = {
  andNode: { width: 140, height: 56 },
  orNode: { width: 140, height: 56 },
  leafNode: { width: 280, height: 240 },
};

const DEFAULT_DIMENSIONS = { width: 160, height: 80 };

function dimensionsFor(nodeType: string | undefined): { width: number; height: number } {
  if (!nodeType) {
    return DEFAULT_DIMENSIONS;
  }
  return NODE_DIMENSIONS[nodeType] ?? DEFAULT_DIMENSIONS;
}

export interface LayoutedElements<NodeType extends Node> {
  nodes: NodeType[];
  edges: Edge[];
}

/**
 * Return a new `nodes` array with each node's `position` recomputed by
 * Dagre (top-to-bottom by default), and the same `edges` array unchanged.
 *
 * Does not mutate its inputs.
 */
export function getLayoutedElements<NodeType extends Node>(
  nodes: NodeType[],
  edges: Edge[],
  direction: "TB" | "LR" = "TB",
): LayoutedElements<NodeType> {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: direction, nodesep: 48, ranksep: 96 });

  for (const node of nodes) {
    const { width, height } = dimensionsFor(node.type);
    dagreGraph.setNode(node.id, { width, height });
  }

  for (const edge of edges) {
    dagreGraph.setEdge(edge.source, edge.target);
  }

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const { width, height } = dimensionsFor(node.type);
    const { x, y } = dagreGraph.node(node.id);
    // Dagre positions by center; React Flow positions by top-left corner.
    return {
      ...node,
      position: { x: x - width / 2, y: y - height / 2 },
    };
  });

  return { nodes: layoutedNodes, edges };
}
