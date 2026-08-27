"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";

import { ConditionForm } from "@/components/rule-builder/ConditionForm";
import { useRuleBuilderActions } from "@/components/rule-builder/RuleBuilderContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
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
      className="flex w-[280px] flex-col gap-2 rounded-lg border-2 border-success bg-surface px-4 py-3 text-sm"
    >
      <Handle type="target" position={Position.Top} />

      <div className="flex items-center justify-between">
        <Badge variant="success">Condition</Badge>
        <Button
          type="button"
          size="sm"
          variant="dangerGhost"
          onClick={() => deleteNode(id)}
          aria-label="Delete node"
        >
          Delete
        </Button>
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
