import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { DreamInterpreter } from "@/components/dream/DreamInterpreter";
import { GlassCard } from "@/components/ui/GlassCard";
import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * Dream Interpreter page (TASK-010, Swapna Prasna): an async Server
 * Component handling only the auth guard (session redirect), mirroring
 * the other dashboard pages. The dream is a Prasna reading for the dream
 * moment — no birth chart is required, so there is no kundli ownership
 * check here; kundli enrichment (if any) is enforced server-side by
 * POST /dream/interpret.
 */
export default async function DreamPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <SectionHeading title="Dream Oracle" />
        <p className="max-w-2xl text-sm text-foreground/70 leading-relaxed">
          Swapna Prasna reads a dream as an omen cast at the moment it
          occurred — the night&rsquo;s eight Yamas, counted from sunset, give
          the dream its classical weight. Describe the dream, when and where
          you had it, and the interpreter casts the chart for that instant.
        </p>
      </div>

      <FeatureGate feature="dream_oracle" title="Dream Oracle" whenHidden="notice">
        <GlassCard>
          <DreamInterpreter />
        </GlassCard>
      </FeatureGate>
    </div>
  );
}
