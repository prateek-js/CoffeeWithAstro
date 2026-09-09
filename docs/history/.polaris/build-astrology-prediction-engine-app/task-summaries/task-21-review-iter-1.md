# Task 21 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Reviewed commit `bf40e0f296bc1914b5c4e4e0606a73f490aff9c9` (Task 21: Pricing & Upgrade UI). All seven of the engineer's claims check out on independent verification — files, AC coverage, no payment-gateway wiring, correct modal wiring, and typecheck/build/jest results all match exactly what was reported. However, introducing `frontend/app/dashboard/layout.tsx` creates a real, unaddressed nested `min-h-screen` layout defect that affects every one of the 12 pre-existing `/dashboard/*` pages, which is squarely the kind of regression this review was asked to check for.

## Verification
- Tests: PASS — reran `npx jest` in `frontend/`: 21 suites / 130 tests passed, 0 failures. Matches the engineer's claim exactly.
- Lint: NOT_RUN — no `.eslintrc*`/`eslint.config.*` exists in `frontend/`; `next build`'s internal "Linting and checking validity of types" step completed without emitting errors.
- Typecheck: PASS — reran `npx tsc --noEmit` in `frontend/`: 0 errors.
- Build: PASS — reran `npx next build`: succeeds; `/pricing` is `○` (static) and `/dashboard/upgrade` is `ƒ` (dynamic), exactly matching the claim.

## Requirements Check
- [x] AC1 (`/pricing` renders Free/Premium cards with feature list + non-functional Upgrade button): met — verified in code and live in-browser (Playwright). `frontend/components/subscription/PricingCards.tsx:109-117` toggles "Upgrade" → disabled "Coming soon" on click, no network call.
- [x] AC2 (hitting the 5-kundli limit redirects to `/dashboard/upgrade?reason=kundli_limit` with explanation): met — `frontend/components/kundli/KundliForm.tsx:73-79` matches the exact `{error: "kundli_limit_reached"}` / 403 shape returned by `frontend/app/api/kundli/route.ts:101-106,166-171`; `frontend/app/dashboard/upgrade/page.tsx:15-20` renders the matching explanation banner for `reason=kundli_limit`.
- [x] AC3 (dashboard nav shows tier badge + token balance): met functionally — `SubscriptionBadge` fetches the existing `GET /api/subscription` proxy (unmodified in this diff, confirmed via `git show --stat`), no duplicate backend call path introduced. However, see Important finding below — the way the badge's containing layout was added visually regresses every existing dashboard page.
- [x] AC4 (token purchase modal, ≥2 packs with ₹ prices, "Buy" → "Coming soon", no real call): met — 3 packs (100/₹1,000, 300/₹2,500, 1000/₹7,000) in `TokenPurchaseModal.tsx:19-23`; no `fetch`/`axios`/payment-gateway reference anywhere in the diff.

## Findings

### Critical
None.

### Important
- **`frontend/app/dashboard/layout.tsx:22-33`**: The new shared layout wraps `{children}` in `<div className="flex-1">`, but every pre-existing dashboard page it now wraps still renders its own root `<div className="flex min-h-screen flex-col ...">` (confirmed present, unchanged, in `frontend/app/dashboard/kundlis/page.tsx:20`, `.../rules/page.tsx:14`, `.../kundlis/[id]/page.tsx:42`, `.../kundlis/new/page.tsx:13`, `.../kundlis/[id]/chart/page.tsx:35`, `.../kundlis/[id]/edit/page.tsx:32`, `.../kundlis/[id]/results/page.tsx:33`, `.../kundlis/[id]/run-rules/page.tsx:34`, `.../rules/[id]/edit/page.tsx:29`, `.../rules/new/page.tsx:13`). Each of these pages now renders inside a document that is `header height + 100vh` tall, producing unnecessary blank space below the fold / an unnecessary scrollbar on every single existing dashboard route that previously fit in one viewport. Should be fixed by either removing the forced `min-h-screen` from the new layout wrapper, or stripping the redundant `min-h-screen` from each pre-existing page now that the shared layout provides page chrome.

### Suggestions
- **`frontend/components/subscription/TokenPurchaseModal.tsx:46-56`**: No `Escape`-key handler, no focus trap, no body-scroll lock while open. Minor a11y/UX gap, not required by plan.md's ACs.
- **`frontend/components/subscription/SubscriptionBadge.tsx:60-62`**: Silently rendering `null` on fetch failure means a transient 502 from `/api/subscription` means the badge never appears for that session load — no retry/backoff. Acceptable for this task's scope, flagged for awareness only.
- **`frontend/components/subscription/PricingCards.tsx:118-121`**: The Free plan tile shows static "No payment required" text rather than any CTA — reasonable reading of AC1, but worth confirming intent doesn't drift if a future task expects a Free-tier CTA too.

Relevant files reviewed: `frontend/app/pricing/page.tsx`, `frontend/app/dashboard/upgrade/page.tsx`, `frontend/app/dashboard/layout.tsx`, `frontend/app/dashboard/page.tsx`, `frontend/app/dashboard/kundlis/page.tsx`, `frontend/app/dashboard/rules/page.tsx`, `frontend/components/subscription/PricingCards.tsx`, `frontend/components/subscription/SubscriptionBadge.tsx`, `frontend/components/subscription/TokenPurchaseModal.tsx`, `frontend/components/kundli/KundliForm.tsx`, `frontend/app/api/kundli/route.ts`, `frontend/app/api/subscription/route.ts`, `frontend/middleware.ts`, `plan.md`.
