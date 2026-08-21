"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";

import { EMPTY_RULE_META, RuleMetaForm } from "@/components/rule-builder/RuleMetaForm";
import { useRuleBuilder } from "@/hooks/useRuleBuilder";
import type { CategoryOption, RawRule, RuleMetaValues, RuleWritePayload } from "@/types/rule-builder";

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
  const { data: session, status: sessionStatus } = useSession();
  const builder = useRuleBuilder();
  const [meta, setMeta] = useState<RuleMetaValues>(EMPTY_RULE_META);
  const [loading, setLoading] = useState(mode === "edit");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // See "not editable" guard below: set instead of calling `builder.loadTree`
  // when the loaded rule is an admin rule and the caller isn't an admin.
  const [isReadOnlyAdminRule, setIsReadOnlyAdminRule] = useState(false);
  // Categories for `RuleMetaForm`'s dropdown (fix iteration 1: review
  // flagged that this component never fetched/passed real categories, so
  // the dropdown always showed only "Uncategorized" — see
  // task-17-review-iter-1.md). Fetched the same way `RulesList` fetches
  // `/api/categories`. Starts `true` (not gated on `mode`, unlike `loading`
  // above) so the form never flashes "Uncategorized" before real options
  // arrive, for both create and edit modes.
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  useEffect(() => {
    // Independent of `mode`/session/role — any authenticated caller may
    // read `/api/categories` (Task 16), and the rule builder's category
    // dropdown must reflect every existing category regardless of who
    // created it or whether the current caller is an admin.
    let cancelled = false;

    async function loadCategories() {
      try {
        const response = await fetch("/api/categories");
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        // Defensive: only accept a real array of category options. Guards
        // against a malformed/unexpected upstream response without ever
        // throwing and blocking the rest of the page from rendering.
        if (!cancelled && Array.isArray(data)) {
          setCategories(data as CategoryOption[]);
        }
      } catch {
        // Non-fatal: the dropdown simply falls back to "Uncategorized"
        // only, mirroring `RuleMetaForm`'s own default-prop fallback.
      } finally {
        if (!cancelled) {
          setCategoriesLoading(false);
        }
      }
    }

    loadCategories();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // `GET /rules/{id}` (via rule_service._is_visible, backend) returns 200
    // with the full condition_tree for *any* admin rule regardless of the
    // caller's role — a known, separately-tracked backend gap (see
    // memory/security_followups.md). Wait for the session's role to resolve
    // before deciding whether to decode that tree into the canvas: deciding
    // while `sessionStatus === "loading"` would treat every caller
    // (including real admins) as non-admin on the first render.
    if (mode !== "edit" || !ruleId || sessionStatus === "loading") {
      return;
    }

    let cancelled = false;

    async function loadRule() {
      setLoading(true);
      setLoadError(null);
      setIsReadOnlyAdminRule(false);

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

        // UI-layer guard (review iteration 1, Important #1): never decode
        // an admin rule's condition_tree into the interactive AND/OR/LEAF
        // canvas for a non-admin caller — `builder.loadTree` must not be
        // called in that case, since calling it (even briefly, before
        // hiding the canvas) already renders every leaf's real params.
        // This does NOT close the separately-tracked backend-level leak
        // (the proxy still returns the raw tree in the JSON response);
        // it only stops this task's UI from rendering it.
        if (rule.is_admin_rule && session?.user?.role !== "ADMIN") {
          if (!cancelled) {
            setIsReadOnlyAdminRule(true);
          }
          return;
        }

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
    // `useRuleBuilder`); only re-run when the rule being loaded or the
    // caller's resolved session role changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, ruleId, sessionStatus, session?.user?.role]);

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
        setSaveError(
          response.status === 403
            ? "You do not have permission to save changes to this rule."
            : "Something went wrong. Please check the form and try again.",
        );
        setIsSaving(false);
        return;
      }

      router.push("/dashboard/rules");
    } catch {
      setSaveError("Something went wrong. Please try again.");
      setIsSaving(false);
    }
  }

  if (loading || categoriesLoading) {
    return <p className="text-sm text-foreground/70">Loading rule…</p>;
  }

  if (loadError) {
    return <p className="text-sm text-red-600">{loadError}</p>;
  }

  // Deliberately renders a blocked/read-only notice instead of the canvas —
  // never mount `RuleBuilderCanvas` for this case, since `builder`'s node
  // state was never populated with the admin rule's tree in the first
  // place (see the load effect's guard above).
  if (isReadOnlyAdminRule) {
    return (
      <p className="text-sm text-foreground/70" data-testid="admin-rule-readonly-notice">
        This is an admin-defined rule. Its condition logic is only visible to admins, so it
        cannot be viewed or edited here.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <RuleMetaForm value={meta} onChange={setMeta} categories={categories} />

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
