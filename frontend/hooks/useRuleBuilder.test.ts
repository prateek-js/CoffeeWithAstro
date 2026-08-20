/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";

import { ROOT_NODE_ID, useRuleBuilder } from "@/hooks/useRuleBuilder";

// `window.confirm` is stubbed per-test since `onBeforeDelete` shows a
// confirmation before removing a non-leaf node with children.
describe("useRuleBuilder", () => {
  it("initializes with a single root AND node and no edges", () => {
    const { result } = renderHook(() => useRuleBuilder());

    expect(result.current.nodes).toHaveLength(1);
    expect(result.current.nodes[0]).toMatchObject({ id: ROOT_NODE_ID, type: "andNode" });
    expect(result.current.edges).toHaveLength(0);
  });

  it("adding a LEAF condition node to the root AND node adds a new node to canvas state", () => {
    const { result } = renderHook(() => useRuleBuilder());

    act(() => {
      result.current.addChild(ROOT_NODE_ID, "LEAF");
    });

    expect(result.current.nodes).toHaveLength(2);
    const leaf = result.current.nodes.find((node) => node.id !== ROOT_NODE_ID);
    expect(leaf).toMatchObject({ type: "leafNode", data: { conditionType: "", params: {} } });

    expect(result.current.edges).toHaveLength(1);
    expect(result.current.edges[0]).toMatchObject({ source: ROOT_NODE_ID, target: leaf!.id });
  });

  it("re-runs Dagre layout (nodes get real positions) after adding a child", () => {
    const { result } = renderHook(() => useRuleBuilder());

    act(() => {
      result.current.addChild(ROOT_NODE_ID, "OR");
    });
    act(() => {
      result.current.addChild(ROOT_NODE_ID, "LEAF");
    });

    const positions = result.current.nodes.map((node) => `${node.position.x},${node.position.y}`);
    expect(new Set(positions).size).toBe(result.current.nodes.length);
  });

  it("updateLeafData merges into the leaf node's data without touching other nodes", () => {
    const { result } = renderHook(() => useRuleBuilder());

    act(() => {
      result.current.addChild(ROOT_NODE_ID, "LEAF");
    });
    const leafId = result.current.nodes.find((node) => node.id !== ROOT_NODE_ID)!.id;

    act(() => {
      result.current.updateLeafData(leafId, {
        conditionType: "planet_in_house",
        params: { planet: "Mars", house: 10 },
      });
    });

    const leaf = result.current.nodes.find((node) => node.id === leafId);
    expect(leaf?.data).toEqual({
      conditionType: "planet_in_house",
      params: { planet: "Mars", house: 10 },
    });
  });

  it("serializeTree produces the AND/OR/LEAF condition_tree JSON shape", () => {
    const { result } = renderHook(() => useRuleBuilder());

    act(() => {
      result.current.addChild(ROOT_NODE_ID, "LEAF");
    });
    const leafId = result.current.nodes.find((node) => node.id !== ROOT_NODE_ID)!.id;
    act(() => {
      result.current.updateLeafData(leafId, {
        conditionType: "retrograde",
        params: { planet: "Saturn" },
      });
    });

    expect(result.current.serializeTree()).toEqual({
      type: "AND",
      children: [{ type: "LEAF", conditionType: "retrograde", params: { planet: "Saturn" } }],
    });
  });

  it("loadTree reconstructs canvas nodes/edges from a condition_tree and lays them out", () => {
    const { result } = renderHook(() => useRuleBuilder());

    act(() => {
      result.current.loadTree({
        type: "OR",
        children: [
          { type: "LEAF", conditionType: "yoga", params: { yogaName: "Gajakesari Yoga" } },
          { type: "LEAF", conditionType: "retrograde", params: { planet: "Mercury" } },
        ],
      });
    });

    expect(result.current.nodes).toHaveLength(3);
    expect(result.current.nodes.find((node) => node.id === ROOT_NODE_ID)).toMatchObject({
      type: "orNode",
    });
    expect(result.current.edges).toHaveLength(2);
    expect(result.current.serializeTree()).toEqual({
      type: "OR",
      children: [
        { type: "LEAF", conditionType: "yoga", params: { yogaName: "Gajakesari Yoga" } },
        { type: "LEAF", conditionType: "retrograde", params: { planet: "Mercury" } },
      ],
    });
  });

  describe("onBeforeDelete", () => {
    let confirmSpy: jest.SpyInstance;

    beforeEach(() => {
      confirmSpy = jest.spyOn(window, "confirm");
    });

    afterEach(() => {
      confirmSpy.mockRestore();
    });

    it("refuses to delete the root node", async () => {
      const { result } = renderHook(() => useRuleBuilder());

      let deleteResult: boolean | { nodes: unknown[]; edges: unknown[] };
      await act(async () => {
        deleteResult = await result.current.onBeforeDelete({
          nodes: [result.current.nodes[0]],
          edges: [],
        });
      });

      expect(deleteResult!).toBe(false);
      expect(result.current.nodes).toHaveLength(1);
      expect(confirmSpy).not.toHaveBeenCalled();
    });

    it("deletes a leaf node without confirmation", async () => {
      const { result } = renderHook(() => useRuleBuilder());
      act(() => {
        result.current.addChild(ROOT_NODE_ID, "LEAF");
      });
      const leaf = result.current.nodes.find((node) => node.id !== ROOT_NODE_ID)!;

      await act(async () => {
        await result.current.onBeforeDelete({ nodes: [leaf], edges: [] });
      });

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(result.current.nodes).toHaveLength(1);
      expect(result.current.edges).toHaveLength(0);
    });

    it("asks for confirmation before removing a non-leaf node with children, and cancels the removal when declined", async () => {
      confirmSpy.mockReturnValue(false);
      const { result } = renderHook(() => useRuleBuilder());
      act(() => {
        result.current.addChild(ROOT_NODE_ID, "AND");
      });
      const child = result.current.nodes.find((node) => node.id !== ROOT_NODE_ID)!;
      act(() => {
        result.current.addChild(child.id, "LEAF");
      });

      await act(async () => {
        await result.current.onBeforeDelete({ nodes: [child], edges: [] });
      });

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      // Nothing was removed: the AND node and its leaf child are both still there.
      expect(result.current.nodes).toHaveLength(3);
    });

    it("removes the whole subtree when confirmed", async () => {
      confirmSpy.mockReturnValue(true);
      const { result } = renderHook(() => useRuleBuilder());
      act(() => {
        result.current.addChild(ROOT_NODE_ID, "AND");
      });
      const child = result.current.nodes.find((node) => node.id !== ROOT_NODE_ID)!;
      act(() => {
        result.current.addChild(child.id, "LEAF");
      });
      expect(result.current.nodes).toHaveLength(3);

      await act(async () => {
        await result.current.onBeforeDelete({ nodes: [child], edges: [] });
      });

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(result.current.nodes).toHaveLength(1);
      expect(result.current.nodes[0].id).toBe(ROOT_NODE_ID);
      expect(result.current.edges).toHaveLength(0);
    });
  });
});
