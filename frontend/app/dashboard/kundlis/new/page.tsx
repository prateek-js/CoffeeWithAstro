import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { KundliForm } from "@/components/kundli/KundliForm";

export default async function NewKundliPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  return (
    <div className="flex min-h-screen flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold">New kundli</h1>
      <KundliForm mode="create" />
    </div>
  );
}
