import type { Metadata } from "next";

import DeploymentHub from "@/components/admin/DeploymentHub";

import { DEPLOY_TARGETS } from "@/lib/deployment-targets";

export const metadata: Metadata = { title: "Deployment Hub — Admin" };

/**
 * Deployment Hub tab (Task 41): links + runbook content only. Role gating
 * matches every other `/admin/*` page (middleware matcher + layout guard).
 * No deploy triggering, no credentials, no provider API calls — see
 * `DeploymentHub`.
 */
export default function AdminDeploymentPage() {
  return <DeploymentHub targets={DEPLOY_TARGETS} />;
}
