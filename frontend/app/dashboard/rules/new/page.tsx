import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { RuleEditorPage } from "@/components/rule-builder/RuleEditorPage";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { assertProfileAccess } from "@/lib/profile-guard";

export default async function NewRulePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (the rules engine is a practitioner
  // tool); sub-routes of /dashboard/rules.
  await assertProfileAccess(session.user.id, "/dashboard/rules");

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading title="New rule" />
      <RuleEditorPage mode="create" />
    </div>
  );
}
