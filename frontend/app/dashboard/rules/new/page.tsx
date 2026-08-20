import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { RuleEditorPage } from "@/components/rule-builder/RuleEditorPage";

export default async function NewRulePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  return (
    <div className="flex min-h-screen flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold">New rule</h1>
      <RuleEditorPage mode="create" />
    </div>
  );
}
