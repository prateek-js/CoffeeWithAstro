import { redirect } from "next/navigation";

import { OperatorManager } from "@/components/admin/OperatorManager";
import { listOperators } from "@/lib/operator-accounts";
import { getOperatorPrincipal } from "@/lib/operator-auth";

export const dynamic = "force-dynamic";

export default async function AdminOperatorsPage() {
  const access = await getOperatorPrincipal();
  if (access.status === "unauthenticated") redirect("/admin/login");
  if (access.status === "forbidden") redirect("/dashboard");

  const operators = await listOperators();
  return (
    <OperatorManager
      currentActorId={access.principal.id}
      initialOperators={operators.map((operator) => ({
        id: operator.id,
        login: operator.login,
        name: operator.name,
        kind: operator.kind,
        ...(operator.environmentManaged ? { environmentManaged: true as const } : {}),
        status: operator.status,
        createdAt: operator.createdAt.toISOString(),
        updatedAt: operator.updatedAt.toISOString(),
      }))}
    />
  );
}
