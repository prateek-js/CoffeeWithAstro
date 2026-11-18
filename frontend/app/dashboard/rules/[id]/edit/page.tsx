import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { RuleEditorPage } from "@/components/rule-builder/RuleEditorPage";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { assertProfileAccess } from "@/lib/profile-guard";

interface EditRulePageProps {
  params: Promise<{ id: string }>;
}

/**
 * Auth guard only — deliberately does not duplicate rule visibility/
 * ownership checks here via Prisma. Unlike kundlis (a simple, Next-owned
 * resource), rule visibility is non-trivial business logic already owned
 * by `backend/app/services/rule_service.py` (own rules + all admin rules
 * visible; 403 for someone else's private rule) and surfaced through
 * `GET /api/rules/[id]`. `RuleEditorPage` renders that proxy's 403/404 as
 * an inline error rather than this page calling `notFound()`/redirecting,
 * mirroring the `useChart`/`ChartTabs` pattern for chart access errors.
 */
export default async function EditRulePage({ params }: EditRulePageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (the rules engine is a practitioner
  // tool); sub-routes of /dashboard/rules.
  await assertProfileAccess(session.user.id, "/dashboard/rules");

  const { id } = await params;

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading title="Edit rule" />
      <RuleEditorPage mode="edit" ruleId={id} />
    </div>
  );
}
