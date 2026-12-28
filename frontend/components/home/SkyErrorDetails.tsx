"use client";

import { useId, useState } from "react";

const SAFE_ERRORS = {
  "place-rate-limited": "Place search is busy right now. Wait a moment and try Find places again.",
  "place-provider-unavailable": "The place provider is unavailable right now. Try Find places again.",
  "place-lookup-unavailable": "Place lookup is temporarily unavailable. Try Find places again.",
  "place-malformed-response": "The place-search response could not be read. Try Find places again.",
  "place-timeout": "Place search timed out. Try Find places again.",
  "place-request-failed": "Place search could not finish. Check your connection and try Find places again.",
  "sky-rate-limited": "Too many local-sky requests are arriving right now. Wait a moment and try again.",
  "sky-unavailable": "The local sky is temporarily unavailable. Try again.",
  "sky-malformed-response": "The local sky returned an unreadable result. Try again.",
  "sky-network": "The local sky could not finish updating. Check your connection and try again.",
  "sky-request-rejected": "The local sky request was rejected. Try again.",
  "sky-request-failed": "The local sky could not finish. Try again.",
} as const;

export type SkyErrorFamily = keyof typeof SAFE_ERRORS;

interface SkyErrorDetailsProps {
  family: SkyErrorFamily;
  route: "/api/sky/places/search" | "/api/sky/overhead";
}

/** A support handoff assembled from known public UI facts, never request or provider data. */
export function SkyErrorDetails({ family, route }: SkyErrorDetailsProps) {
  const instanceId = useId();
  const [displayedAt] = useState(() => new Date().toISOString());
  const [copyState, setCopyState] = useState<"idle" | "copied" | "unavailable">("idle");
  const details = [
    "CoffeeWithAstro local sky error",
    `Error family: ${family}`,
    `Public route: ${route}`,
    `Displayed at: ${displayedAt}`,
    `Local instance: error-${instanceId} (not a server trace ID)`,
    `Message: ${SAFE_ERRORS[family]}`,
  ].join("\n");

  async function copyDetails() {
    setCopyState("idle");
    try {
      if (typeof navigator.clipboard?.writeText !== "function") {
        setCopyState("unavailable");
        return;
      }
      await navigator.clipboard.writeText(details);
      setCopyState("copied");
    } catch {
      setCopyState("unavailable");
    }
  }

  return (
    <div className="min-w-0 space-y-2">
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-primary bg-surface px-3 py-2 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        onClick={() => void copyDetails()}
      >
        {copyState === "copied" ? "Copied error details" : "Copy error details"}
      </button>
      <p
        role="status"
        aria-label="Copy result"
        aria-live="polite"
        aria-atomic="true"
        className="text-sm text-foreground"
      >
        {copyState === "copied"
          ? "Error details copied."
          : copyState === "unavailable"
            ? "Could not copy automatically. Select and copy the error details below."
            : ""}
      </p>
      {copyState === "unavailable" && (
        <textarea
          aria-label="Error details for manual copying"
          readOnly
          rows={7}
          value={details}
          onFocus={(event) => event.currentTarget.select()}
          className="w-full resize-y rounded-md border border-border bg-surface p-3 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      )}
    </div>
  );
}
