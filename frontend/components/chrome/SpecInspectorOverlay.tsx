"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

import { getSpecEntry } from "@/lib/spec-catalog";

/**
 * Studio-chrome Spec Inspector overlay (plan.md Task 37).
 *
 * When armed (toggle in the dashboard nav), the next click on any element
 * carrying a `data-spec-id` attribute opens a fixed-position panel showing
 * that element's catalog entry — UX intent, API binding, and props schema —
 * without navigating away from the page. The intercepted click is always
 * swallowed (preventDefault + stopPropagation on the capture phase) so
 * inspecting a link/button never triggers its action mid-inspection.
 *
 * RENDER GATING: like `FidelityToggle`, this returns `null` unless the
 * session user is an `ADMIN`, so a non-admin authenticated user never sees
 * the toggle AND never gets the global click listener mounted at all —
 * the feature is genuinely inert for non-admins, not visually hidden.
 * (Click-capture listeners would otherwise add real overhead/risk even
 * with no visible UI.)
 */
export function SpecInspectorOverlay() {
  const { data: session, status } = useSession();
  const [inspecting, setInspecting] = useState(false);
  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(null);

  const isAdmin = status === "authenticated" && session?.user?.role === "ADMIN";

  useEffect(() => {
    if (!isAdmin) {
      return;
    }

    function handleClick(event: MouseEvent) {
      if (!inspecting) {
        return;
      }
      // Walk up from the click target: the annotated element may be a
      // descendant of the actually-clicked node (e.g. text inside a Card).
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const annotated = target.closest("[data-spec-id]");
      if (!annotated) {
        // Clicked an un-annotated area: stay in inspecting mode, don't
        // hijack the click.
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const specId = annotated.getAttribute("data-spec-id");
      if (specId) {
        setSelectedSpecId(specId);
        setInspecting(false);
      }
    }

    // Capture phase so the inspector sees the click before any React
    // handler (which attaches at the root, bubble phase) can act on it.
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick);
  }, [isAdmin, inspecting]);

  if (!isAdmin) {
    return null;
  }

  const entry = selectedSpecId ? getSpecEntry(selectedSpecId) : undefined;

  return (
    <>
      <button
        type="button"
        aria-pressed={inspecting}
        data-testid="spec-inspector-arm"
        onClick={() => {
          setInspecting((prev) => !prev);
          if (inspecting) setSelectedSpecId(null);
        }}
        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
          inspecting
            ? "border-warning bg-warning text-white"
            : "border-border bg-surface text-foreground/80"
        }`}
      >
        Inspect Specs
      </button>

      {inspecting && (
        <div
          data-testid="spec-inspector-banner"
          className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-3 bg-warning/90 px-4 py-2 text-sm font-medium text-white"
        >
          <span>Spec Inspector active — click an annotated component to inspect it.</span>
          <button
            type="button"
            onClick={() => setInspecting(false)}
            className="rounded border border-white/50 px-2 py-0.5 text-xs hover:bg-white/10"
          >
            Cancel
          </button>
        </div>
      )}

      {entry && (
        <div
          role="dialog"
          aria-label={`Spec: ${entry.name}`}
          data-testid="spec-inspector-panel"
          className="fixed bottom-4 right-4 z-[100] w-96 rounded-lg border border-border bg-surface p-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base font-semibold">{entry.name}</h2>
            <button
              type="button"
              aria-label="Close spec panel"
              onClick={() => setSelectedSpecId(null)}
              className="rounded border border-border px-2 py-0.5 text-xs hover:bg-surface-muted"
            >
              Close
            </button>
          </div>
          <p className="mt-1 text-xs text-foreground/60">{entry.surface}</p>

          <div className="mt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground/60">UX intent</h3>
            <p className="mt-1 text-sm text-foreground/90">{entry.intent}</p>
          </div>

          <div className="mt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground/60">API binding</h3>
            {entry.apiBinding.length === 0 ? (
              <p className="mt-1 text-sm text-foreground/70">None — presentational primitive.</p>
            ) : (
              <ul className="mt-1 list-inside list-disc text-sm text-foreground/90">
                {entry.apiBinding.map((binding) => (
                  <li key={binding}>{binding}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground/60">Props schema</h3>
            <ul className="mt-1 text-sm text-foreground/90">
              {entry.propsSchema.map((prop) => (
                <li key={prop.name}>
                  <code className="rounded bg-surface-muted px-1">{prop.name}</code>
                  <span className="text-foreground/60">
                    {" "}
                    {prop.type}
                    {prop.required ? " (required)" : ""}
                  </span>
                  {prop.description && <span className="text-foreground/70"> — {prop.description}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
