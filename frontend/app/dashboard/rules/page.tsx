import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { RulesList } from "@/components/rules/RulesList";
import { buttonVariants } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";

export default async function RulesListPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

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
