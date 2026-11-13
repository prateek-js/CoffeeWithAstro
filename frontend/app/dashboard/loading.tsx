import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";

export default function DashboardLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-8">
      <GlassCard glow className="w-full max-w-lg p-2">
        <CosmicBrewLoader
          title="Brewing Your Cosmic Sanctuary..."
          subtitle="Aligning planetary transits & personal charts"
        />
      </GlassCard>
    </div>
  );
}
