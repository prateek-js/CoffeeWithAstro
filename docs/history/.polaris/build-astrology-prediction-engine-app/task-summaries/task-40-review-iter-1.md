# Task 40 Review — Iteration 1

**Commit:** `3919dee` — "Add Task 40: real Barista Chat, Coffee Cup Reader, native Design System + Export Dossier"
**Verdict:** REQUEST_CHANGES

## Verification

- TypeScript (`npx tsc --noEmit` in `mobile/`): PASS (exit 0)
- Lint (`npx expo lint`): PASS (exit 0, no output)
- Build (`npx expo export --platform ios`): PASS (bundle produced; `dist/` cleaned up afterward)
- Backend contract checked against `backend/app/routers/ai_chat.py`, `backend/app/schemas/ai_chat.py`, `backend/app/routers/coffee_reading.py`
- Web counterparts diffed: `frontend/lib/dossier.ts`, `frontend/components/coffee/ImageUploader.tsx`, `frontend/components/kundli/ExportDossierButton.tsx`

## Requirements Check (Acceptance Criteria)

- [x] AC 1 — AI chat sends real messages to `POST /ai/chat`, renders real replies, counter/balance from `{free_questions_remaining, token_balance}`. Verified: `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx` — placeholder logic fully removed (grep for "coming soon" in the screen finds only a doc-comment reference); `postAiChat` sends `{kundli_id, message, conversation_history}` — field names/shape match `ChatRequest` exactly (`conversation_history: [{role, content}]`, omitted when empty, which the schema permits as `Optional`). Counters set from each successful response; no local simulation remains.
- [x] AC 2 — 402 `quota_exhausted` opens `UpgradePrompt`. Verified: detection via `isQuotaExhausted` (status-code 402 + `detail` string check in `mobile/lib/api.ts`), not string matching on a message; quota counters are NOT overwritten on 402 (only on success). Used identically in both `ai-chat.tsx` and `coffee-reader.tsx`.
- [~] AC 3 — Coffee Cup Reader capture/upload/render. Mostly verified: multipart `FormData` with `kundli_id` form field + `image` file part matches `File(...) == "image"` / `Form(...) == "kundli_id"` in `coffee_reading.py`; raw `fetch` avoids the JSON Content-Type bug; 422/402/403/404 all handled. **Gap:** no client-side ≤5MB check (see Important #4) — engineer's claim of "mirroring the server" validation is only half true (JPEG/PNG constrained at the picker; size not checked anywhere client-side, unlike web's `ImageUploader.tsx` which enforces `MAX_IMAGE_BYTES`).
- [x] AC 4 — Design System screen renders live tokens from `mobile/lib/theme.tsx` (verified `THEMES`/`TYPOGRAPHY` imported, no duplicated token values; hardcoded colors are only the self-documented swatch rationale). `Share.share()` used in `ExportDossierModalNative`. **Gap:** the Export Dossier modal is dead code — nothing renders it (see Critical #1), so this AC is not demonstrably met as shipped.

## Findings

### Critical

- **`mobile/components/chrome/ExportDossierModalNative.tsx` (entire file) — never rendered anywhere.** Grep across `mobile/app/` and `mobile/components/` shows the component has no caller: no kundli-detail entry, no nav link, no route mounts it. Web reaches its equivalent via `ExportDossierButton` on `frontend/app/dashboard/kundlis/[id]/page.tsx`; mobile has no equivalent entry point. The acceptance criterion "Export Dossier modal ... using `Share.share()`" cannot be demonstrated by any user path — the well-built modal (correct dossier assembly, evaluate-store bridge, themed) is unreachable dead code. The engineer's summary claims "same data assembly as web" but never claims it's wired up; the commit message and plan file list imply chrome parity that a user cannot actually reach. Fix: add an entry point (e.g. an "Export Dossier" action on the kundli detail screen, mirroring web's placement) and register/verify navigation to it.

### Important

- **`mobile/app.json` — missing iOS permission usage descriptions for expo-image-picker.** No `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription` in `ios.infoPlist`, and no `expo-camera`/`expo-image-picker` plugin config. This works in Expo Go (which supplies its own permissions), but in a dev-client or standalone build `launchCameraAsync`/photo-library access will fail or crash — the classic silent on-device failure flagged in the dispatch. The plan's validation convention is Expo Go, so this is not a plan violation, but the gap should be flagged now: add `NSCameraUsageDescription` and `NSPhotoLibraryUsageDescription` (and Android `CAMERA` permission note) before any non-Expo-Go run, or document explicitly that Expo-Go-only is the supported target for this feature.
- **`mobile/components/coffee/ImageCaptureNative.tsx:167-178` — hardcoded colors in a new themed screen.** `borderColor: "#888"`, `backgroundColor: "#0001"`, `color: "#c0392b"` (x2). Task 40's own convention (followed by every other new screen in this commit: `ai-chat.tsx`, `coffee-reader.tsx`, `design-system.tsx`, `ExportDossierModalNative.tsx` all use `theme.colors`) is violated here; the component accepts no theme and will render off-palette under all 4 themes. Fix: take `useTheme()` and use `c.border` / `c.danger` / `c.surfaceMuted` equivalents.
- **`mobile/components/coffee/ImageCaptureNative.tsx` — no client-side size validation.** The doc comment claims the image is "constrained ... by asking the picker for `image/jpeg` compression" and leans on `quality: 0.8`, but `launchImageLibraryAsync` applies quality only to transformable assets, and a picked large PNG is passed through unmodified — a >5MB library pick reaches the network and only fails at the server (422). Web (`ImageUploader.tsx`) enforces `MAX_IMAGE_BYTES` client-side before upload; the claimed "mirrors the server" parity doesn't exist for size. At minimum check `asset.fileSize` (expo-image-picker provides it) against 5MB before accepting the image, and surface the same friendly message the 422 path uses.
- **`mobile/package.json` / `mobile/app.json` — `expo-sharing` installed (and its config plugin added) but never used.** The final code uses RN core `Share.share()`; the dependency and the `app.json` plugin entry are dead weight the summary itself admits. Remove the dep (`npm uninstall expo-sharing`) and the `"expo-sharing"` plugin entry — unnecessary deps in a mobile app have real install/bundle cost.

### Suggestions

- **`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx:63-65`** — the initial "N free questions left" derives from `FREE_AI_QUESTION_LIMIT − freeQuestionsUsed` even when the user's tokens/quota state has diverged (e.g. quota exhausted shows "10 free questions left" until the first send). Acceptable pre-first-response placeholder, but consider `Math.min` against a server field if the subscription response ever carries one. Self-noted by the engineer.
- **`mobile/lib/config.ts:47`** — `FREE_AI_QUESTION_LIMIT`'s docstring still describes the old client-side simulation. Cosmetic doc drift, self-noted.
- **`mobile/components/chrome/ExportDossierModalNative.tsx:107`** — 401 after mount renders "Please sign in to export a dossier." inside the modal while the rest of the app presumably handles the 401 via `onUnauthorized`; harmless duplication, fine as-is.

## Scope Check

- No backend files touched: confirmed via `git show 3919dee --stat` (all paths under `mobile/`).
- No web files touched: confirmed; the dossier port lives only in `mobile/lib/dossier.ts`.
- Fidelity mode / Spec Inspector not ported: confirmed — deliberate plan-sanctioned boundary.
- `.polaris/` untouched by the commit: confirmed.
- Dep additions minimal apart from the unused `expo-sharing` (see Important #4): `expo-image-picker` is genuinely used.

## Dossier Parity Check

`diff mobile/lib/dossier.ts frontend/lib/dossier.ts` — the only differences are doc comments; the code (formatDate, formatPlanet, selectCurrentDasha, formatMatchedRule, matchedRulesSection, buildDossierMarkdown, all Markdown strings and ordering) is identical. The `{"dashas": [...]}` wrapper is handled via `chart.dashas?.dashas ?? []`, avoiding the Task 31 wrapper bug class. The evaluate-store bridge receives real data: `mobile/app/(tabs)/kundlis/[id]/run-rules.tsx:70` calls `setEvaluateResult(id, stored)` on every successful evaluate, and `getEvaluateResult` reads it — real data, not always-empty (session-scoped null is handled with the "run the rules" note, same as web).

## Verification Commands Re-run

```
cd mobile && npx tsc --noEmit     # exit 0
cd mobile && npx expo lint        # exit 0
cd mobile && npx expo export --platform ios  # exit 0; dist/ removed
```
