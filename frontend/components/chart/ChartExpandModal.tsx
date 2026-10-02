"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

export interface ChartExpandModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  inspector?: React.ReactNode;
  controls?: React.ReactNode;
}

export function ChartExpandModal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  inspector,
  controls,
}: ChartExpandModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5 lg:p-8 animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="relative flex flex-col w-full max-w-7xl max-h-[96vh] rounded-3xl border border-border/80 bg-surface/95 text-foreground shadow-2xl overflow-hidden backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 px-6 py-4 bg-surface-muted/40">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold tracking-widest text-primary">
              Expanded Chart View
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-foreground/60 mt-0.5">{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-3">
            {controls}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground/80 hover:bg-surface-muted hover:text-foreground transition-all shadow-sm"
              aria-label="Close expanded chart"
              data-testid="close-expanded-chart"
            >
              <span>✕</span>
              <span>Close (Esc)</span>
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className={`grid gap-6 items-start justify-center ${inspector ? "lg:grid-cols-[minmax(0,1fr)_380px]" : "grid-cols-1"}`}>
            {/* Giant Chart Wrapper */}
            <div className="flex flex-col items-center justify-center p-4 sm:p-8 rounded-2xl bg-background/50 border border-border/50 shadow-inner w-full">
              <div className="w-full max-w-[720px] aspect-square flex items-center justify-center">
                {children}
              </div>
            </div>

            {/* Optional Inspector / Legend / Scrubber Side Panel */}
            {inspector && (
              <div className="w-full flex flex-col gap-4 max-h-[720px] overflow-y-auto">
                {inspector}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
