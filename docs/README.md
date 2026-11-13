# CoffeeWithAstro — Docs Index

> **Purpose:** one page that tells any agent (or human) which document to
> read for what. Read this first; everything else is self-contained.
>
> Last updated: 2026-11-12.

## Read-first map

| Document | Purpose | When to read |
|---|---|---|
| [`docs/bugs.md`](bugs.md) | **Bug & issue ledger** — portable, self-contained; Open → Resolved workflow, never delete entries | **Read FIRST before any code work.** Record new bugs here, not in tasks.md |
| [`docs/tasks.md`](tasks.md) | **Canonical Feature & Task Ledger** (TASK-001..020+) — Single source of truth for all tasks, roadmaps, and feature planning across the repo | **Mandatory for all agents.** Update before and in the SAME commit as the work it closes |
| [`docs/ui-features-web.md`](ui-features-web.md) | Brief inventory of every Next.js web surface | When designing/building web UI |
| [`docs/ui-features-mobile.md`](ui-features-mobile.md) | Brief inventory of every Expo mobile surface | When designing/building mobile UI |
| [`docs/mcp-agent-connect.md`](mcp-agent-connect.md) | How users connect their own AI agent (MCP + OAuth login): steps, tools, limits, operator checklist, troubleshooting | Working on `/mcp`, `/oauth/*`, `/agent/v1`, or supporting a user connecting an agent |
| [`docs/admin-runbook.md`](admin-runbook.md) | Admin panel: auth layers + network-exposure patterns (Vercel Firewall / Cloudflare / nginx); Yearly Report flag + credit rate | Ops changes to `/admin` |
| [`docs/3D_CHART_PLAN.md`](3D_CHART_PLAN.md) | 3D Celestial Chart Viewer spec & math reference | Reference only; tasks consolidated into `docs/tasks.md` (TASK-012..019) |
| [`docs/history/`](history/) | Archived `.polaris/` build record + admin-scaffold prototype | Only when auditing the original build or mining admin-UX design ideas |
| [`docs/gcp-migration.md`](gcp-migration.md) | Contingency plan for moving off Vercel/Railway | Only if migration is on the table |
| [`docs/n8n-workflows.json`](n8n-workflows.json) | n8n automation workflow export | Reference only |

## Repo-root design & planning docs

| File | Purpose | Status |
|---|---|---|
| [`ui-design.md`](../ui-design.md) | **Original product & engineering spec** — the 7 functional modules (Daily Brew, Kundli chart, Tasseography, Transits, Synastry, Barista Chat, Dossier) + screen hierarchy. Aspirational; features marked in the ledgers as shipped/deferred | Source of truth for the *vision*; several items since amended (see below) |
| [`plan.md`](../plan.md) | Visual reskin implementation plan (2026-09-07) | Archived; consolidated into `docs/tasks.md` (TASK-RESKIN) |
| [`README.md`](../README.md) | Repo overview + setup | Start here for a code-level tour |

## How the Yearly Report works (TASK-054)

The Yearly Report turns a saved chart into a plain-language report for one
calendar year, for users who do not read charts. The backend
(`POST /yearly-report`) first computes every fact itself from the real
chart: Vimshottari dasha windows, Jupiter / Saturn / Rahu / Ketu sign
changes with houses, Sade Sati status, Chara Dasha windows and Jaimini
rashi-drishti contacts, plus matched rules-engine findings. From those it
builds up to five fixed "Year at a Glance" cards. Only then does it make one
AI call, which writes a paragraph per card, a section per lens (Parashari
and Jaimini) and a "why did this happen" synthesis from the facts it was
given; the model never counts houses or picks dates. Each report uses one AI
credit; if the AI is unavailable or returns nothing usable the credit is
refunded and the user still gets the factual timeline and cards (response
`degraded: true`). Years outside birth year .. current year + 5 are rejected
before any credit is taken. The web page lives at
`/dashboard/kundlis/[id]/yearly-report` behind the `yearly_report` flag, and
"Download PDF" uses the browser's print-to-PDF. Details, verification status
and open items: [`docs/tasks.md`](tasks.md) (TASK-054); the page: [`docs/ui-features-web.md`](ui-features-web.md);
ops (flag, `AI_CREDIT_RATE_YEARLY_REPORT`, troubleshooting): [`docs/admin-runbook.md`](admin-runbook.md) §5.

## Amendments that override ui-design.md

- **Amendment 6** — `/admin` has deliberately no IP-allowlist/VPN middleware
  in code (network-layer patterns instead).
- **Amendment 7** (commit `7d66cee`, 2026-09-02) — **web chat surface
  removed**; "Barista Astro AI" chat is mobile-only. Any new standalone web
  chat feature is out of scope.

## `docs/history/` directory

- `docs/history/.polaris/` — Polaris workflow artifacts from the original
  46-task build (requirements, plan, per-task review iterations +
  summaries, status.json). **Historical record only** — the build is
  finished and deployed; all feature work now runs through
  `docs/tasks.md`. Not referenced by any live code. Safe to ignore unless
  auditing how the original build was executed.
- `docs/history/admin-scaffold/` — archived design scaffold from an AI
  Studio prototype, kept as design inspiration for the admin UX. Not
  built, deployed, or referenced by any live code; do not develop here.

## Conventions

- **Single task ledger:** all task planning, status changes, and feature definitions live ONLY in [`docs/tasks.md`](tasks.md). Never create fragmented task files or separate plan files across the directory when multi-agent working.
- **Ledger discipline:** code + ledger entry land in the same commit; memory
  updated after push.
- **Theme tokens only** in all web/mobile UI.
- **Tests are the gates:** `backend/.venv/bin/pytest`,
  `cd frontend && npx jest && npx tsc --noEmit`,
  `cd mobile && npx tsc --noEmit` (mobile has no jest).
- **Deploy:** push to `main` → Vercel + Railway auto-deploy.
