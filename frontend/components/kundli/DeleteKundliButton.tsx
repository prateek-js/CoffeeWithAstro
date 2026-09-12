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
        className="inline-flex items-center gap-1.5 rounded-md border border-danger/30 bg-danger/5 px-2.5 py-1.5 text-xs font-medium text-danger transition-all hover:bg-danger/15 hover:border-danger/60 hover:-translate-y-0.5 hover:shadow-sm disabled:opacity-50 disabled:hover:translate-y-0"
        title="Delete Profile"
        aria-label="Delete Profile"
      >
        <svg
          className="h-3.5 w-3.5 shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
          />
        </svg>
        <span>{isDeleting ? "Deleting..." : "Delete"}</span>
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
