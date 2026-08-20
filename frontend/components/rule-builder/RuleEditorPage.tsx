"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { EMPTY_RULE_META, RuleMetaForm } from "@/components/rule-builder/RuleMetaForm";
import { useRuleBuilder } from "@/hooks/useRuleBuilder";
import type { RawRule, RuleMetaValues, RuleWritePayload } from "@/types/rule-builder";

// React Flow relies on browser-only layout measurement (ResizeObserver) —
// see plan.md Task 15's acceptance criterion "the canvas component is
// wrapped in `next/dynamic({ ssr: false })`".
const RuleBuilderCanvas = dynamic(
  () => import("@/components/rule-builder/RuleBuilderCanvas").then((mod) => mod.RuleBuilderCanvas),
  { ssr: false },
);

export interface RuleEditorPageProps {
  mode: "create" | "edit";
  ruleId?: string;
}

/**
 * Client-side orchestrator for both the "new rule" and "edit rule" pages:
 * owns the `useRuleBuilder` canvas state, `RuleMetaForm` state, loading an
 * existing rule (`edit` mode) from `GET /api/rules/[id]`, and saving via
 * `POST /api/rules` (create) or `PATCH /api/rules/[id]` (edit).
 *
 * `app/dashboard/rules/new/page.tsx` and `app/dashboard/rules/[id]/edit/page.tsx`
 * are async Server Components that only perform the auth guard (mirroring
 * `app/dashboard/kundlis/new/page.tsx`'s existing pattern) and then render
 * this component, which owns all client interactivity.
 */
export function RuleEditorPage({ mode, ruleId }: RuleEditorPageProps) {
  const router = useRouter();
  const builder = useRuleBuilder();
  const [meta, setMeta] = useState<RuleMetaValues>(EMPTY_RULE_META);
  const [loading, setLoading] = useState(mode === "edit");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (mode !== "edit" || !ruleId) {
      return;
    }

    let cancelled = false;

    async function loadRule() {
      setLoading(true);
      setLoadError(null);

      try {
        const response = await fetch(`/api/rules/${ruleId}`);
        if (!response.ok) {
          if (!cancelled) {
            setLoadError(
              response.status === 403
                ? "You do not have access to this rule."
                : response.status === 404
                  ? "Rule not found."
                  : "Failed to load rule. Please try again.",
            );
          }
          return;
        }

        const rule = (await response.json()) as RawRule;
        if (cancelled) return;

        setMeta({
          name: rule.name,
          categoryId: rule.category_id,
          sentiment: rule.sentiment,
          strength: rule.strength,
          summary: rule.summary,
        });
        builder.loadTree(rule.condition_tree);
      } catch {
        if (!cancelled) {
          setLoadError("Failed to load rule. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadRule();
    return () => {
      cancelled = true;
    };
    // `builder.loadTree` is stable across renders (memoized by
    // `useRuleBuilder`); only re-run when the rule being loaded changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, ruleId]);

  async function handleSave() {
    setSaveError(null);
    setIsSaving(true);

    const payload: RuleWritePayload = {
      name: meta.name,
      category_id: meta.categoryId,
      condition_tree: builder.serializeTree(),
      sentiment: meta.sentiment,
      strength: meta.strength,
      summary: meta.summary,
    };

    try {
      const endpoint = mode === "create" ? "/api/rules" : `/api/rules/${ruleId}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        setSaveError("Something went wrong. Please check the form and try again.");
        setIsSaving(false);
        return;
      }

      router.push("/dashboard/rules");
    } catch {
      setSaveError("Something went wrong. Please try again.");
      setIsSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-foreground/70">Loading rule…</p>;
  }

  if (loadError) {
    return <p className="text-sm text-red-600">{loadError}</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <RuleMetaForm value={meta} onChange={setMeta} />

      <RuleBuilderCanvas
        nodes={builder.nodes}
        edges={builder.edges}
        onNodesChange={builder.onNodesChange}
        onEdgesChange={builder.onEdgesChange}
        onBeforeDelete={builder.onBeforeDelete}
        rootId={builder.rootId}
        addChild={builder.addChild}
        updateLeafData={builder.updateLeafData}
      />

      {saveError && <p className="text-sm text-red-600">{saveError}</p>}

      <button
        type="button"
        onClick={handleSave}
        disabled={isSaving}
        className="w-fit rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
      >
        {isSaving ? "Saving..." : mode === "create" ? "Create rule" : "Save changes"}
      </button>
    </div>
  );
}
