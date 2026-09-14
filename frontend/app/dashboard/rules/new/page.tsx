import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { RuleEditorPage } from "@/components/rule-builder/RuleEditorPage";
import { SectionHeading } from "@/components/ui/SectionHeading";

export default async function NewRulePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading title="New rule" />
      <RuleEditorPage mode="create" />
    </div>
  );
}
