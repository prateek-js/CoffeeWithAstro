import type { HTMLAttributes, ReactNode } from "react";

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function GlassCard({ children, className = "", ...props }: GlassCardProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-border bg-surface/50 p-6 backdrop-blur-xl shadow-[0_8px_32px_0_rgba(0,0,0,0.1)] ${className}`}
      {...props}
    >
      {/* Subtle top glare/highlight inside the card */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      {children}
    </div>
  );
}
