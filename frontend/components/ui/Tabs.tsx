"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Segmented-pill tab switcher — the visual pattern originated in
 * `PricingCards.tsx`'s plans/credits toggle, extracted here so every tab row
 * in the app (chart views, prediction categories, transit filters, the
 * dashboard's top nav, ...) shares one track-with-sliding-pill look instead
 * of each screen inventing its own button-row style.
 *
 * Supports both same-page tabs (`onChange`) and route-based tabs (`href`,
 * for `DashboardNav`) in the same list. `role="tab"`/`aria-selected` and an
 * optional `testId` are preserved per item so existing tests keep working.
 */

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  href?: string;
  testId?: string;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  active: T;
  onChange?: (id: T) => void;
  ariaLabel?: string;
  size?: "sm" | "md";
  className?: string;
}

export function Tabs<T extends string = string>({
  items,
  active,
  onChange,
  ariaLabel,
  size = "md",
  className,
}: TabsProps<T>) {
  const padding = size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface/80 p-1 backdrop-blur-md ${className ?? ""}`}
    >
      {items.map((item) => {
        const isActive = item.id === active;
        const pillClassName = `whitespace-nowrap rounded-lg font-medium transition-all ${padding} ${
          isActive
            ? "bg-primary text-white shadow-sm"
            : "text-foreground/70 hover:text-foreground"
        }`;

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              role="tab"
              aria-selected={isActive}
              data-testid={item.testId}
              className={pillClassName}
            >
              {item.label}
            </Link>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={item.testId}
            onClick={() => onChange?.(item.id)}
            className={pillClassName}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
