import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { KundliForm } from "@/components/kundli/KundliForm";
import { SectionHeading } from "@/components/ui/SectionHeading";

export default async function NewKundliPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading title="New kundli" />
      <KundliForm mode="create" />
    </div>
  );
}
