"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";

import { useRuleBuilderActions } from "@/components/rule-builder/RuleBuilderContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { RuleBuilderNode } from "@/hooks/useRuleBuilder";

/**
 * Operator node rendering "AND". Every child edge below this node must all
 * evaluate to true for the node itself to pass (see
 * `backend/app/services/evaluator.py::evaluate_tree`).
 */
export function ANDNode({ id }: NodeProps<RuleBuilderNode>) {
  const { rootId, addChild, deleteNode } = useRuleBuilderActions();
  const isRoot = id === rootId;

  return (
    <div
      data-testid={`and-node-${id}`}
      className="flex min-w-[140px] flex-col items-center gap-2 rounded-lg border-2 border-primary bg-surface px-4 py-3 text-sm"
    >
      <Handle type="target" position={Position.Top} />

      <Badge variant="primary">AND</Badge>

      <div className="flex flex-wrap justify-center gap-1">
        <Button type="button" size="sm" variant="secondary" onClick={() => addChild(id, "AND")}>
          + AND
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => addChild(id, "OR")}>
          + OR
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => addChild(id, "LEAF")}>
          + Condition
        </Button>
      </div>

      {!isRoot && (
        <Button
          type="button"
          size="sm"
          variant="dangerGhost"
          onClick={() => deleteNode(id)}
          aria-label="Delete node"
        >
          Delete
        </Button>
      )}

      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
