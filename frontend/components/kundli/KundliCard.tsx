"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/ui/Card";

export interface KundliCardData {
  id: string;
  name: string;
  dateOfBirth: Date | string;
  timeOfBirth: string;
  placeOfBirth: string;
}

function formatDate(dateOfBirth: Date | string): string {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) {
    return String(dateOfBirth);
  }
  return dob.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Saved-charts grid card. The whole card links to the detail page, so the
 * edit/delete icon buttons call `preventDefault`/`stopPropagation` to keep
 * those clicks from navigating. `h-full` + flex column + line-clamps give
 * every card in a grid row the same height with long text truncating.
 */
export function KundliCard({ kundli }: { kundli: KundliCardData }) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDelete(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();

    const confirmed = window.confirm(
      "Delete this kundli? This action cannot be undone.",
    );
    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(`/api/kundli/${kundli.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        setDeleteError("Failed to delete kundli. Please try again.");
        setIsDeleting(false);
        return;
      }

      // Already on the list page — refresh it instead of pushing to it
      // (push would be a redundant history entry; the detail page's
      // DeleteKundliButton does push because it's on a different page).
      router.refresh();
    } catch {
      setDeleteError("Failed to delete kundli. Please try again.");
      setIsDeleting(false);
    }
  }

  return (
    <Link
      href={`/dashboard/kundlis/${kundli.id}`}
      className="relative block h-full"
    >
      <Card hoverable className="h-full">
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 text-lg font-medium">{kundli.name}</h3>
            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href={`/dashboard/kundlis/${kundli.id}/edit`}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  router.push(`/dashboard/kundlis/${kundli.id}/edit`);
                }}
                className="rounded-md border border-border bg-surface p-1.5 text-foreground/60 transition-all hover:border-primary/60 hover:text-primary disabled:opacity-50"
                title="Edit Profile"
                aria-label={`Edit ${kundli.name}`}
              >
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.8}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
                  />
                </svg>
              </Link>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="rounded-md border border-border bg-surface p-1.5 text-foreground/60 transition-all hover:border-danger/60 hover:text-danger disabled:opacity-50"
                title="Delete Profile"
                aria-label={`Delete ${kundli.name}`}
              >
                <svg
                  className="h-3.5 w-3.5"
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
              </button>
            </div>
          </div>
          <p className="line-clamp-1 text-sm text-foreground/70">
            {formatDate(kundli.dateOfBirth)} at {kundli.timeOfBirth}
          </p>
          <p className="line-clamp-2 text-sm text-foreground/70">
            {kundli.placeOfBirth}
          </p>
          {deleteError && (
            <p className="text-xs text-danger">{deleteError}</p>
          )}
        </div>
      </Card>
    </Link>
  );
}
