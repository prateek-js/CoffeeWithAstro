"use client";

import { useState } from "react";

import { buttonVariants } from "@/components/ui/Button";
import { ExportDossierModal } from "@/components/chrome/ExportDossierModal";

/**
 * Kundli-detail entry point for the Export Dossier feature (plan.md Task
 * 36). The detail page (`app/dashboard/kundlis/[id]/page.tsx`) is a server
 * component, so opening/closing the modal needs a small client boundary —
 * mirrors `DeleteKundliButton`'s reason for existing on the same page.
 *
 * Uses `buttonVariants` (Task 26) for visual consistency with the rest of
 * this task's new UI, even though the surrounding page has not yet been
 * migrated off its pre-Task-26 hardcoded classes (out of this task's scope
 * — see task summary).
 */
export function ExportDossierButton({ kundliId }: { kundliId: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={buttonVariants({ variant: "outline", size: "md" })}
      >
        Export Dossier
      </button>
      <ExportDossierModal
        kundliId={kundliId}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}
