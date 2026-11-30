import { AdminPageHeader, AdminSection } from "@/components/admin/ui";
import type { DeployTarget } from "@/lib/deployment-targets";

/**
 * Deployment Hub tab content (Task 41).
 *
 * Purely informational: one card per deploy target with an external
 * dashboard link, plus runbook content derived from the root `README.md`'s
 * deployment section (Task 18). No deploy triggering, no stored
 * credentials, no provider API calls — deliberately a Server Component
 * with zero client interactivity.
 *
 * Styled from the shared admin kit (Task 9 of the admin portal UI
 * cleanup) — `AdminPageHeader` plus one `AdminSection` per runbook block
 * — with no per-component style constants. Per-component choices:
 *   - Each deploy target keeps its `data-testid="deploy-card"` surface,
 *     now the kit's token `Card` classes (`rounded-xl border border-border
 *     bg-surface p-4 shadow-sm`) instead of the old hardcoded
 *     light/dark border pair.
 *   - The two runbook blocks ("Environment variables", "Migrations &
 *     health checks") become `AdminSection`s — same `h2` headings, same
 *     content verbatim.
 *   - All text, links and the checklist/env-var lists are unchanged; the
 *     smoke test pins the test id, headings, link hrefs and content.
 */
export default function DeploymentHub({ targets }: { targets: DeployTarget[] }) {
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Deployment Hub"
        description="Links and runbooks for the three deploy targets. This tab never triggers deploys and stores no credentials."
      />

      <div className="grid gap-4 md:grid-cols-3">
        {targets.map((target) => (
          <div
            key={target.name}
            className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 shadow-sm"
            data-testid="deploy-card"
          >
            <h2 className="font-serif text-lg font-semibold">{target.name}</h2>
            <p className="text-xs text-foreground/60">{target.platform}</p>
            <ul className="list-inside list-disc text-xs text-foreground/70">
              {target.checklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <a
              href={target.dashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-auto text-sm underline underline-offset-4"
            >
              Open {target.name} dashboard
            </a>
          </div>
        ))}
      </div>

      <AdminSection title="Environment variables">
        <div className="grid gap-4 text-xs md:grid-cols-3">
          {targets.map((target) => (
            <div key={target.name}>
              <p className="mb-1 font-mono font-semibold">{target.name}</p>
              <ul className="flex flex-col gap-0.5 font-mono text-foreground/70">
                {target.envVars.map((envVar) => (
                  <li key={envVar}>{envVar}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-xs text-foreground/60">
          Full tables: root <span className="font-mono">README.md</span> (Deployment section).
        </p>
      </AdminSection>

      <AdminSection title="Migrations &amp; health checks">
        <ul className="list-inside list-disc text-xs text-foreground/70">
          <li>
            Backend: Prisma migrations run from <span className="font-mono">frontend/</span> against
            the shared <span className="font-mono">DATABASE_URL</span> before the Cloud Run revision
            receives traffic.
          </li>
          <li>
            Backend health check: <span className="font-mono">GET /health</span> must return{" "}
            <span className="font-mono">{`{"status": "ok"}`}</span> (used as the Cloud Run startup
            probe).
          </li>
          <li>
            Frontend: built from <span className="font-mono">frontend/Dockerfile</span> (Next.js
            standalone output) and deployed by{" "}
            <span className="font-mono">deploy/gcp/deploy.sh</span>.
          </li>
          <li>
            Mobile: <span className="font-mono">eas build --platform all</span> for store builds;
            update <span className="font-mono">EXPO_PUBLIC_*</span> URLs first.
          </li>
        </ul>
      </AdminSection>

      <p className="text-xs text-foreground/60">
        Restricting who can reach this panel is documented in{" "}
        <span className="font-mono">docs/admin-runbook.md</span>.
      </p>
    </div>
  );
}
