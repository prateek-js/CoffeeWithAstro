"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { setActiveKundli } from "@/lib/active-kundli";

export function SetActiveChartClient({ id }: { id: string }) {
  const router = useRouter();

  useEffect(() => {
    setActiveKundli(id).then(() => {
      router.push("/dashboard/chart");
    });
  }, [id, router]);

  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center gap-4">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"></div>
      <p className="text-sm text-foreground/70 animate-pulse">Loading chart...</p>
    </div>
  );
}
