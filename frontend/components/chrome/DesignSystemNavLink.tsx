"use client";

import { useState } from "react";

import { DesignSystemModal } from "@/components/chrome/DesignSystemModal";

/**
 * Minimal dashboard-nav entry point for the Design System modal (plan.md
 * Task 36's acceptance criterion: "the modal opened from dashboard nav").
 * `/design-system` (the standalone page) remains reachable directly by URL
 * regardless of this control.
 */
export function DesignSystemNavLink() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="text-sm underline underline-offset-4"
      >
        Design System
      </button>
      <DesignSystemModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
