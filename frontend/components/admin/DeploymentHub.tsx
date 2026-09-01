import type { DeployTarget } from "@/lib/deployment-targets";

/**
 * Deployment Hub tab content (Task 41).
 *
 * Purely informational: one card per deploy target with an external
 * dashboard link, plus runbook content derived from the root `README.md`'s
 * deployment section (Task 18). No deploy triggering, no stored
 * credentials, no provider API calls — deliberately a Server Component
 * with zero client interactivity.
 */
export default function DeploymentHub({ targets }: { targets: DeployTarget[] }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Deployment Hub</h1>
        <p className="mt-1 text-sm text-foreground/70">
          Links and runbooks for the three deploy targets. This tab never triggers deploys and
          stores no credentials.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {targets.map((target) => (
          <div
            key={target.name}
            className="flex flex-col gap-2 rounded-2xl border border-black/10 p-4 dark:border-white/15"
            data-testid="deploy-card"
          >
            <h2 className="font-semibold">{target.name}</h2>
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

      <section className="flex flex-col gap-2 rounded-2xl border border-black/10 p-4 dark:border-white/15">
        <h2 className="font-semibold">Environment variables</h2>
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
      </section>

      <section className="flex flex-col gap-2 rounded-2xl border border-black/10 p-4 dark:border-white/15">
        <h2 className="font-semibold">Migrations &amp; health checks</h2>
        <ul className="list-inside list-disc text-xs text-foreground/70">
          <li>
            Backend: Prisma migrations run from <span className="font-mono">frontend/</span> against
            the shared <span className="font-mono">DATABASE_URL</span> before the Railway deploy
            receives traffic.
          </li>
          <li>
            Backend health check: <span className="font-mono">GET /health</span> must return{" "}
            <span className="font-mono">{`{"status": "ok"}`}</span> (configured as the Railway
            healthcheck path).
          </li>
          <li>
            Frontend: Vercel build is pinned by <span className="font-mono">vercel.json</span> to{" "}
            <span className="font-mono">frontend/</span> with <span className="font-mono">npm run build</span>.
          </li>
          <li>
            Mobile: <span className="font-mono">eas build --platform all</span> for store builds;
            update <span className="font-mono">EXPO_PUBLIC_*</span> URLs first.
          </li>
        </ul>
      </section>

      <p className="text-xs text-foreground/60">
        Restricting who can reach this panel is documented in{" "}
        <span className="font-mono">docs/admin-runbook.md</span>.
      </p>
    </div>
  );
}
