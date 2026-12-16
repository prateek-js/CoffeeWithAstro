import Link from "next/link";
import { buttonVariants } from "@/components/ui/Button";

export function ResearchTeaser({ count, showUpgrade }: { count: number; showUpgrade: boolean }) {
  return (
    <section className="flex max-w-xl flex-col gap-4 rounded-2xl border border-primary/30 bg-primary/10 p-6">
      <h2 className="font-serif text-xl font-semibold">Research Lab is a Premium astrologer feature</h2>
      <p className="text-sm text-foreground/75">
        There {count === 1 ? "is" : "are"} currently {count} public {count === 1 ? "chart" : "charts"}. Upgrade to browse reduced, consented birth-year and city-level placements for research.
      </p>
      {showUpgrade ? (
        <Link href="/dashboard/upgrade" className={buttonVariants({ className: "self-start" })}>
          Upgrade to Premium
        </Link>
      ) : null}
    </section>
  );
}
