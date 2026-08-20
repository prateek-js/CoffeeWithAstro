"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";

import { useRuleBuilderActions } from "@/components/rule-builder/RuleBuilderContext";
import type { RuleBuilderNode } from "@/hooks/useRuleBuilder";

/**
 * Operator node rendering "OR". At least one child edge below this node
 * must evaluate to true for the node itself to pass (see
 * `backend/app/services/evaluator.py::evaluate_tree`).
 */
export function ORNode({ id }: NodeProps<RuleBuilderNode>) {
  const { rootId, addChild, deleteNode } = useRuleBuilderActions();
  const isRoot = id === rootId;

  return (
    <div
      data-testid={`or-node-${id}`}
      className="flex min-w-[140px] flex-col items-center gap-2 rounded-lg border-2 border-amber-600 bg-amber-50 px-4 py-3 text-sm dark:bg-amber-950"
    >
      <Handle type="target" position={Position.Top} />

      <span className="font-semibold tracking-wide text-amber-700 dark:text-amber-300">OR</span>

      <div className="flex flex-wrap justify-center gap-1">
        <button
          type="button"
          onClick={() => addChild(id, "AND")}
          className="rounded border border-amber-600 px-2 py-0.5 text-xs"
        >
          + AND
        </button>
        <button
          type="button"
          onClick={() => addChild(id, "OR")}
          className="rounded border border-amber-600 px-2 py-0.5 text-xs"
        >
          + OR
        </button>
        <button
          type="button"
          onClick={() => addChild(id, "LEAF")}
          className="rounded border border-amber-600 px-2 py-0.5 text-xs"
        >
          + Condition
        </button>
      </div>

      {!isRoot && (
        <button
          type="button"
          onClick={() => deleteNode(id)}
          aria-label="Delete node"
          className="text-xs text-red-600 underline underline-offset-2"
        >
          Delete
        </button>
      )}

      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
