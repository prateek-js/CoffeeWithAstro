import { redirect } from "next/navigation";

import { auth } from "@/auth";

export default async function DashboardPage() {
  const session = await auth();

  if (!session) {
    redirect("/signin");
  }

  return (
    <div className="flex flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p>
        Welcome, {session.user?.name ?? session.user?.email ?? "there"}.
      </p>
      <p className="text-sm text-foreground/70">Role: {session.user?.role}</p>
      <a
        href="/dashboard/kundlis"
        className="text-sm underline underline-offset-4"
      >
        My kundlis
      </a>
      <a
        href="/dashboard/dream"
        className="text-sm underline underline-offset-4"
      >
        Dream Interpreter
      </a>
      {session.user?.role === "ADMIN" && (
        <a href="/admin" className="text-sm underline underline-offset-4">
          Admin control panel
        </a>
      )}
      <a href="/signout" className="text-sm underline underline-offset-4">
        Sign out
      </a>
    </div>
  );
}
