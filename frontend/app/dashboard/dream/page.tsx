import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { DreamInterpreter } from "@/components/dream/DreamInterpreter";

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
    <div className="flex flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Dream Interpreter</h1>
        <Link
          href="/dashboard"
          className="text-sm underline underline-offset-4"
        >
          Back to dashboard
        </Link>
      </div>
      <p className="max-w-2xl text-sm text-foreground/70">
        Swapna Prasna reads a dream as an omen cast at the moment it
        occurred — the night&rsquo;s eight Yamas, counted from sunset, give
        the dream its classical weight. Describe the dream, when and where
        you had it, and the interpreter casts the chart for that instant.
      </p>

      <DreamInterpreter />
    </div>
  );
}
