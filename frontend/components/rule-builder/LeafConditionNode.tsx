"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";

import { ConditionForm } from "@/components/rule-builder/ConditionForm";
import { useRuleBuilderActions } from "@/components/rule-builder/RuleBuilderContext";
import type { RuleBuilderNode } from "@/hooks/useRuleBuilder";

/**
 * Leaf node: a single condition-tree LEAF. Renders `ConditionForm` inline
 * (condition-type dropdown + type-specific parameter inputs) — see
 * `condition_tree`'s LEAF shape in `backend/app/services/evaluator.py`.
 */
export function LeafConditionNode({ id, data }: NodeProps<RuleBuilderNode>) {
  const { conditionTypes, updateLeafData, deleteNode } = useRuleBuilderActions();

  return (
    <div
      data-testid={`leaf-node-${id}`}
      className="flex w-[280px] flex-col gap-2 rounded-lg border-2 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald-950"
    >
      <Handle type="target" position={Position.Top} />

      <div className="flex items-center justify-between">
        <span className="font-semibold tracking-wide text-emerald-700 dark:text-emerald-300">
          Condition
        </span>
        <button
          type="button"
          onClick={() => deleteNode(id)}
          aria-label="Delete node"
          className="text-xs text-red-600 underline underline-offset-2"
        >
          Delete
        </button>
      </div>

      <ConditionForm
        conditionTypes={conditionTypes}
        value={{
          conditionType: data.conditionType ?? "",
          params: data.params ?? {},
        }}
        onChange={(next) =>
          updateLeafData(id, { conditionType: next.conditionType, params: next.params })
        }
      />
    </div>
  );
}
