"use client";

import { useEffect, useState } from "react";

export type ToastVariant = "info" | "success" | "warning" | "danger";

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  info: "border-accent/40 bg-surface text-foreground shadow-lg",
  success: "border-success/40 bg-surface text-foreground shadow-lg",
  warning: "border-warning/40 bg-surface text-foreground shadow-lg",
  danger: "border-danger/40 bg-surface text-foreground shadow-lg",
};

const VARIANT_ACCENT_CLASSES: Record<ToastVariant, string> = {
  info: "text-accent",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

export interface ToastInput {
  title: string;
  message?: string;
  variant?: ToastVariant;
  /** Auto-dismiss delay in ms; 0 disables auto-dismiss. Default 6000. */
  duration?: number;
}

export interface ToastItem extends ToastInput {
  id: string;
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const variant = toast.variant ?? "info";
  const duration = toast.duration ?? 6000;

  useEffect(() => {
    // Mount-transition: flip to visible one frame after mount so the CSS
    // translate/opacity transition plays.
    const raf = requestAnimationFrame(() => setVisible(true));

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    if (duration > 0) {
      timeoutId = setTimeout(() => {
        setVisible(false);
        // Give the exit transition time to play before unmounting.
        setTimeout(() => onDismiss(toast.id), 300);
      }, duration);
    }

    return () => {
      cancelAnimationFrame(raf);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [toast.id, duration, onDismiss]);

  function handleClose() {
    setVisible(false);
    setTimeout(() => onDismiss(toast.id), 300);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto w-80 rounded-xl border p-4 ${VARIANT_CLASSES[variant]} transition-all duration-300 motion-reduce:transition-none ${
        visible
          ? "translate-y-0 opacity-100"
          : "-translate-y-2 opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 shrink-0 ${VARIANT_ACCENT_CLASSES[variant]}`} aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{toast.title}</p>
          {toast.message && (
            <p className="mt-1 text-sm text-foreground/70">{toast.message}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-1 text-foreground/50 transition-colors hover:text-foreground"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function Toast({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 top-4 z-50 flex flex-col gap-2"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
