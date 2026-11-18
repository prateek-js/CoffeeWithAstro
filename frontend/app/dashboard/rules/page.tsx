import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { RulesList } from "@/components/rules/RulesList";
import { buttonVariants } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { assertProfileAccess } from "@/lib/profile-guard";

export default async function RulesListPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only (the rules engine is a practitioner tool).
  await assertProfileAccess(session.user.id, "/dashboard/rules");

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading
        title="Rules"
        action={
          <Link href="/dashboard/rules/new" className={buttonVariants()}>
            New rule
          </Link>
        }
      />

      <RulesList />
    </div>
  );
}
