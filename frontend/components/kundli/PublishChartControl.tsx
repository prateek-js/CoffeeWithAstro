"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CAPTION_TEXT, CAPTION_VERSION, CONSENT_LABEL } from "@/lib/public-chart-caption";
import type { UserProfile } from "@/lib/user-profile";

export interface PublishChartControlProps {
  kundliId: string;
  isPublic: boolean;
  profile: UserProfile;
  canPublish: boolean;
}

export function PublishChartControl({
  kundliId,
  isPublic,
  profile,
  canPublish,
}: PublishChartControlProps) {
  const [published, setPublished] = useState(isPublic);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const actionGuard = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setPublished(isPublic);
  }, [isPublic, kundliId]);

  function closeDialog() {
    setDialogOpen(false);
    setConsent(false);
    setError("");
    window.requestAnimationFrame(() => {
      containerRef.current?.querySelector("button")?.focus();
    });
  }

  useEffect(() => {
    if (!dialogOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.getElementById("publish-chart-cancel")?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDialog();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        "input:not([disabled]), button:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])",
      ) ?? []);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [dialogOpen]);

  if (!published && (profile !== "ASTROLOGER" || !canPublish)) return null;

  async function publish() {
    if (!consent || actionGuard.current) return;
    actionGuard.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/kundli/${kundliId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true, captionVersion: CAPTION_VERSION }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null) as { error?: unknown } | null;
        setError(data?.error === "city_resolution_failed"
          ? "This chart could not be published because a city-level place could not be verified. Update the saved location to a clear city and retry."
          : "This chart could not be published. Please try again.");
        actionGuard.current = false;
        setPending(false);
        return;
      }
      setPublished(true);
      closeDialog();
      actionGuard.current = false;
      setPending(false);
    } catch {
      setError("This chart could not be published while offline. Please try again.");
      actionGuard.current = false;
      setPending(false);
    }
  }

  async function makePrivate() {
    if (actionGuard.current) return;
    actionGuard.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/kundli/${kundliId}/publish`, { method: "DELETE" });
      if (!response.ok) {
        setError("This chart could not be made private. Please try again.");
      } else {
        setPublished(false);
      }
    } catch {
      setError("This chart could not be made private while offline. Please try again.");
    } finally {
      actionGuard.current = false;
      setPending(false);
    }
  }

  return (
    <div ref={containerRef} className="flex flex-wrap items-center gap-2">
      {published ? (
        <>
          <Badge variant="success">Public</Badge>
          <Button type="button" variant="outline" size="sm" onClick={makePrivate} isLoading={pending}>
            Make private
          </Button>
        </>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
          Make public for research
        </Button>
      )}
      {error && !dialogOpen ? <p role="alert" className="w-full text-xs text-danger">{error}</p> : null}

      {dialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="publish-chart-caption-heading"
            className="flex w-full max-w-lg flex-col gap-4 rounded-2xl border border-border bg-surface p-6 text-foreground shadow-2xl"
          >
            <h2 id="publish-chart-caption-heading" className="font-serif text-xl font-semibold">
              Make this chart public for research?
            </h2>
            <p className="text-sm leading-6 text-foreground/80">{CAPTION_TEXT}</p>
            <label className="flex items-start gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                className="mt-1 h-4 w-4 accent-primary"
              />
              <span>{CONSENT_LABEL}</span>
            </label>
            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                id="publish-chart-cancel"
                type="button"
                variant="outline"
                onClick={closeDialog}
              >
                Cancel
              </Button>
              <Button type="button" onClick={publish} disabled={!consent} isLoading={pending}>
                Publish chart
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
