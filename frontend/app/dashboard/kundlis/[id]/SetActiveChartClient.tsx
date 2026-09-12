"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { setActiveKundli } from "@/lib/active-kundli";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";

export function SetActiveChartClient({ id }: { id: string }) {
  const router = useRouter();

  useEffect(() => {
    setActiveKundli(id).then(() => {
      router.push("/dashboard/chart");
    });
  }, [id, router]);

  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center p-8">
      <CosmicBrewLoader
        title="Selecting Celestial Chart..."
        subtitle="Aligning birth coordinates with your fresh cosmic brew"
      />
    </div>
  );
}
