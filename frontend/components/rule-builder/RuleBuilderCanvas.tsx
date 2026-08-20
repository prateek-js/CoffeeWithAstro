"use client";

import "@xyflow/react/dist/style.css";

import { useEffect, useMemo, useState } from "react";
import { Background, Controls, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import type { Edge, OnBeforeDelete, OnEdgesChange, OnNodesChange } from "@xyflow/react";

import { ANDNode } from "@/components/rule-builder/ANDNode";
import { LeafConditionNode } from "@/components/rule-builder/LeafConditionNode";
import { ORNode } from "@/components/rule-builder/ORNode";
import {
  RuleBuilderContext,
  type RuleBuilderActions,
} from "@/components/rule-builder/RuleBuilderContext";
import type { RuleBuilderNode, RuleBuilderNodeData, RuleBuilderNodeKind } from "@/hooks/useRuleBuilder";
import type { ConditionType } from "@/types/rule-builder";

const nodeTypes = {
  andNode: ANDNode,
  orNode: ORNode,
  leafNode: LeafConditionNode,
};

export interface RuleBuilderCanvasProps {
  nodes: RuleBuilderNode[];
  edges: Edge[];
  onNodesChange: OnNodesChange<RuleBuilderNode>;
  onEdgesChange: OnEdgesChange<Edge>;
  onBeforeDelete: OnBeforeDelete<RuleBuilderNode, Edge>;
  rootId: string;
  addChild: (parentId: string, kind: RuleBuilderNodeKind) => void;
  updateLeafData: (nodeId: string, data: Partial<RuleBuilderNodeData>) => void;
}

function RuleBuilderInner(props: RuleBuilderCanvasProps) {
  const { nodes, edges, onNodesChange, onEdgesChange, onBeforeDelete, rootId, addChild, updateLeafData } =
    props;
  const reactFlow = useReactFlow<RuleBuilderNode, Edge>();
  const [conditionTypes, setConditionTypes] = useState<ConditionType[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadConditionTypes() {
      try {
        const response = await fetch("/api/condition-types");
        if (!response.ok) return;
        const data = (await response.json()) as ConditionType[];
        if (!cancelled) {
          setConditionTypes(data);
        }
      } catch {
        // Best-effort: leave the dropdown empty (still selectable to "" /
        // no type chosen) rather than blocking the whole canvas.
      }
    }

    loadConditionTypes();
    return () => {
      cancelled = true;
    };
  }, []);

  const actions: RuleBuilderActions = useMemo(
    () => ({
      rootId,
      conditionTypes,
      addChild,
      updateLeafData,
      deleteNode: (nodeId: string) => {
        void reactFlow.deleteElements({ nodes: [{ id: nodeId }] });
      },
    }),
    [rootId, conditionTypes, addChild, updateLeafData, reactFlow],
  );

  return (
    <RuleBuilderContext.Provider value={actions}>
      <div
        data-testid="rule-builder-canvas"
        style={{ width: "100%", height: "600px" }}
        className="rounded border border-black/10 dark:border-white/15"
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onBeforeDelete={onBeforeDelete}
          fitView
        >
          <Background />
          <Controls />
        </ReactFlow>
      </div>
    </RuleBuilderContext.Provider>
  );
}

/**
 * The interactive AND/OR rule tree canvas (React Flow v12 + Dagre
 * auto-layout). A controlled component: all node/edge state and mutation
 * callbacks are owned by `useRuleBuilder` and passed in as props by the
 * caller (see `components/rule-builder/RuleEditorPage.tsx`) — this
 * component only owns the React Flow viewport itself, the `useReactFlow()`
 * instance needed for `deleteElements`, and the condition-types fetch.
 *
 * Callers MUST load this component via `next/dynamic({ ssr: false })` — see
 * `RuleEditorPage.tsx` — since React Flow relies on browser-only layout
 * APIs with no meaningful server-rendered output.
 */
export function RuleBuilderCanvas(props: RuleBuilderCanvasProps) {
  return (
    <ReactFlowProvider>
      <RuleBuilderInner {...props} />
    </ReactFlowProvider>
  );
}
