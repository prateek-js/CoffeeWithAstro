"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { TransitEvent, TransitEventSeverity } from "@/lib/transit-events";

/**
 * Notification-center bell + dropdown inbox (docs/tasks.md TASK-001d).
 *
 * Presentation-only: all state (events, read/unread, toasting) lives in the
 * parent via `useTransitAlerts` (TASK-001e), which mounts this in the
 * dashboard header. The bell toggles a panel listing persisted alerts with
 * mark-read / mark-all-read / clear actions; unread count renders as a
 * badge on the bell.
 *
 * Panel a11y: opens on click (not hover — keyboard-friendly), closes on
 * outside pointerdown and Escape, focus returns to the bell button.
 */

export interface NotificationCenterProps {
  events: TransitEvent[];
  readIds: Set<string>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClear: () => void;
}

const SEVERITY_BADGE: Record<TransitEventSeverity, "primary" | "accent" | "success" | "warning" | "danger"> = {
  info: "accent",
  success: "success",
  warning: "warning",
  danger: "danger",
};

function formatEventDate(observedOn: string): string {
  const date = new Date(`${observedOn}T00:00:00`);
  if (Number.isNaN(date.getTime())) return observedOn;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function NotificationCenter({ events, readIds, onMarkRead, onMarkAllRead, onClear }: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelTitleId = useId();

  const unreadCount = events.filter((event) => !readIds.has(event.id)).length;

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        bellRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={bellRef}
        type="button"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className="lofi-target relative rounded-md border border-border bg-surface p-2 text-foreground/80 transition-colors hover:text-foreground"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path
            d="M12 3a6 6 0 0 0-6 6v3.2c0 .5-.2 1-.5 1.4L4 16a1 1 0 0 0 .8 1.6h14.4A1 1 0 0 0 20 16l-1.5-2.4a2.5 2.5 0 0 1-.5-1.4V9a6 6 0 0 0-6-6Z"
            strokeLinejoin="round"
          />
          <path d="M10 20a2 2 0 0 0 4 0" strokeLinecap="round" />
        </svg>
        {unreadCount > 0 && (
          <span
            data-testid="unread-badge"
            className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border border-primary/30 bg-primary/15 px-1 text-[10px] font-semibold text-primary"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-labelledby={panelTitleId}
          className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] shadow-2xl"
        >
          <div className="lofi-target rounded-xl border border-border bg-surface p-4 shadow-lg">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={panelTitleId} className="text-sm font-semibold">
                Cosmic alerts
              </h2>
              {events.length > 0 && (
                <div className="flex items-center gap-1.5">
                  {unreadCount > 0 && (
                    <Button variant="ghost" size="sm" onClick={onMarkAllRead}>
                      Mark all read
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={onClear}>
                    Clear
                  </Button>
                </div>
              )}
            </div>

            {events.length === 0 ? (
              <p className="text-sm text-foreground/70">
                No cosmic alerts yet — the sky is quiet.
              </p>
            ) : (
              <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto">
                {events.map((event) => {
                  const isRead = readIds.has(event.id);
                  return (
                    <li key={event.id}>
                      <button
                        type="button"
                        onClick={() => onMarkRead(event.id)}
                        aria-label={isRead ? undefined : `Mark "${event.detail}" as read`}
                        className={`lofi-target w-full rounded-lg border p-3 text-left transition-colors ${
                          isRead
                            ? "border-border bg-surface-muted text-foreground/60"
                            : "border-primary/40 bg-surface-muted text-foreground"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium">{event.detail}</p>
                          {!isRead && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                          )}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <Badge variant={SEVERITY_BADGE[event.severity]}>{event.kind}</Badge>
                          <span className="text-xs text-foreground/60">
                            {formatEventDate(event.observedOn)}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
