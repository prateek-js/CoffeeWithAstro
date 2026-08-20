import type { Edge } from "@xyflow/react";

import { getLayoutedElements } from "@/lib/dagre-layout";
import type { RuleBuilderNode } from "@/hooks/useRuleBuilder";

function operatorNode(id: string, type: "andNode" | "orNode" = "andNode"): RuleBuilderNode {
  return { id, type, data: {}, position: { x: 0, y: 0 } };
}

function leafNode(id: string): RuleBuilderNode {
  return { id, type: "leafNode", data: { conditionType: "", params: {} }, position: { x: 0, y: 0 } };
}

describe("getLayoutedElements", () => {
  it("returns distinct x/y positions for a three-node tree (root AND with two leaf children)", () => {
    const nodes: RuleBuilderNode[] = [operatorNode("root"), leafNode("leaf-1"), leafNode("leaf-2")];
    const edges: Edge[] = [
      { id: "root->leaf-1", source: "root", target: "leaf-1" },
      { id: "root->leaf-2", source: "root", target: "leaf-2" },
    ];

    const { nodes: layoutedNodes } = getLayoutedElements(nodes, edges);

    expect(layoutedNodes).toHaveLength(3);

    const positions = layoutedNodes.map((node) => node.position);
    const uniquePositions = new Set(positions.map((pos) => `${pos.x},${pos.y}`));
    expect(uniquePositions.size).toBe(3);

    const root = layoutedNodes.find((node) => node.id === "root")!;
    const leaf1 = layoutedNodes.find((node) => node.id === "leaf-1")!;
    const leaf2 = layoutedNodes.find((node) => node.id === "leaf-2")!;

    // Top-to-bottom layout: the root sits above both children.
    expect(root.position.y).toBeLessThan(leaf1.position.y);
    expect(root.position.y).toBeLessThan(leaf2.position.y);

    // The two sibling leaves are placed side by side (different x).
    expect(leaf1.position.x).not.toBe(leaf2.position.x);
  });

  it("does not mutate the input nodes/edges arrays", () => {
    const nodes: RuleBuilderNode[] = [operatorNode("root"), leafNode("leaf-1")];
    const edges: Edge[] = [{ id: "root->leaf-1", source: "root", target: "leaf-1" }];
    const originalPosition = { ...nodes[0].position };

    getLayoutedElements(nodes, edges);

    expect(nodes[0].position).toEqual(originalPosition);
  });

  it("lays out a single root node without error", () => {
    const nodes: RuleBuilderNode[] = [operatorNode("root")];

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(nodes, []);

    expect(layoutedNodes).toHaveLength(1);
    expect(layoutedEdges).toHaveLength(0);
    expect(Number.isFinite(layoutedNodes[0].position.x)).toBe(true);
    expect(Number.isFinite(layoutedNodes[0].position.y)).toBe(true);
  });
});
