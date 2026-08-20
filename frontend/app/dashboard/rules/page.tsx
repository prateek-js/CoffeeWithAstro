import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { RulesList } from "@/components/rules/RulesList";

export default async function RulesListPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  return (
    <div className="flex min-h-screen flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Rules</h1>
        <Link
          href="/dashboard/rules/new"
          className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          New rule
        </Link>
      </div>

      <RulesList />
    </div>
  );
}
