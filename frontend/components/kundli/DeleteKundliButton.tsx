"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Client-side delete confirmation control for the kundli detail page.
 *
 * Not listed among Task 10's explicit file list, but the task's Scope
 * bullet calls out "delete confirmation" as covered UI, and deleting a
 * kundli via a server component page requires a client boundary somewhere
 * to hold the confirm dialog + fetch call — see task summary Deviations.
 */
export function DeleteKundliButton({ kundliId }: { kundliId: string }) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    const confirmed = window.confirm(
      "Delete this kundli? This action cannot be undone.",
    );
    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    setError(null);

    try {
      const response = await fetch(`/api/kundli/${kundliId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        setError("Failed to delete kundli. Please try again.");
        setIsDeleting(false);
        return;
      }

      router.push("/dashboard/kundlis");
      router.refresh();
    } catch {
      setError("Failed to delete kundli. Please try again.");
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isDeleting}
        className="text-sm text-red-600 underline underline-offset-4 disabled:opacity-50"
      >
        {isDeleting ? "Deleting..." : "Delete"}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
