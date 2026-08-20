"use client";

import { createContext, useContext } from "react";

import type { RuleBuilderNodeData, RuleBuilderNodeKind } from "@/hooks/useRuleBuilder";
import type { ConditionType } from "@/types/rule-builder";

/**
 * Actions/data every custom node (`ANDNode`, `ORNode`, `LeafConditionNode`)
 * needs but cannot receive as a normal prop, since React Flow's `nodeTypes`
 * only ever passes each node component its own `NodeProps` (id, data,
 * selected, ...) — never arbitrary extra props from the parent canvas.
 *
 * Kept in its own module (rather than defined inline in
 * `RuleBuilderCanvas.tsx`) so node components can import it without a
 * circular module dependency on the canvas component that renders them.
 */
export interface RuleBuilderActions {
  rootId: string;
  conditionTypes: ConditionType[];
  addChild: (parentId: string, kind: RuleBuilderNodeKind) => void;
  updateLeafData: (nodeId: string, data: Partial<RuleBuilderNodeData>) => void;
  /** Requests deletion of a node via React Flow's `deleteElements`, which routes through `onBeforeDelete`. */
  deleteNode: (nodeId: string) => void;
}

export const RuleBuilderContext = createContext<RuleBuilderActions | null>(null);

export function useRuleBuilderActions(): RuleBuilderActions {
  const actions = useContext(RuleBuilderContext);
  if (!actions) {
    throw new Error(
      "useRuleBuilderActions must be used within <RuleBuilderContext.Provider> (i.e. inside RuleBuilderCanvas).",
    );
  }
  return actions;
}
