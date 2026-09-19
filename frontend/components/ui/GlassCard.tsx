import type { HTMLAttributes, ReactNode } from "react";

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  glow?: boolean;
  interactive?: boolean;
  contentClassName?: string;
}

export function GlassCard({
  children,
  className = "",
  glow = false,
  interactive = false,
  contentClassName = "",
  ...props
}: GlassCardProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-border/70 bg-surface/75 p-6 backdrop-blur-2xl shadow-[0_8px_32px_0_rgba(0,0,0,0.12)] transition-all duration-300 ${
        glow ? "cosmic-glow-gold" : ""
      } ${
        interactive
          ? "hover:-translate-y-1 hover:border-primary/50 hover:shadow-[0_16px_40px_0_rgba(0,0,0,0.2)]"
          : ""
      } ${className}`}
      {...props}
    >
      {/* Subtle top glare/highlight inside the card */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
      {/* Faint corner warmth */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-primary/5 blur-2xl" />
      <div className={`relative z-10 ${contentClassName}`}>{children}</div>
    </div>
  );
}
