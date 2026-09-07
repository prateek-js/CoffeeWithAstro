import type { ReactNode } from "react";

/**
 * Page/section title row (plan.md Task 26): a heading, an optional muted
 * subtitle beneath it, and an optional trailing action (typically a
 * `Button`-styled link like "New kundli"/"New rule"). Replaces the
 * `<div className="flex items-center justify-between">` + raw `<h1>`
 * pattern duplicated across the kundli/rules list pages.
 */
export interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  as?: "h1" | "h2" | "h3";
  className?: string;
}

const SIZE_CLASSES: Record<"h1" | "h2" | "h3", string> = {
  h1: "font-serif text-2xl font-semibold",
  h2: "font-serif text-lg font-semibold",
  h3: "font-serif text-base font-semibold",
};

export function SectionHeading({ title, subtitle, action, as = "h1", className = "" }: SectionHeadingProps) {
  const Heading = as;

  return (
    <div className={`lofi-target flex items-center justify-between gap-4 ${className}`.trim()}>
      <div className="flex flex-col gap-1">
        <Heading className={SIZE_CLASSES[as]}>{title}</Heading>
        {subtitle && <p className="text-sm text-foreground/70">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}
