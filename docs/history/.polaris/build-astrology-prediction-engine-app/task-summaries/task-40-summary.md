# Task 40 Summary — Mobile — Real Barista Chat, Coffee Cup Reader & Chrome Parity

**Status:** DONE
**Commit:** `3919dee` — "Add Task 40: real Barista Chat, Coffee Cup Reader, native Design System + Export Dossier"

## What was implemented

### 1. Real Barista Chat (`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx` — MODIFY)
Replaced Task 23's placeholder response logic entirely:
- Every send now calls Task 31's `POST /ai/chat` via a new `postAiChat` helper in `mobile/lib/api.ts`, sending `{kundli_id, message, conversation_history}` — the history is built from the message list already rendered (all prior turns, in order), matching `backend/app/schemas/ai_chat.py`'s `ChatRequest`.
- The reply and the response's authoritative `{free_questions_remaining, token_balance}` are rendered directly. The counter now reads "N free questions left" (server value); it initializes on load from `getSubscription`'s `freeQuestionsUsed` (subtractive: `FREE_AI_QUESTION_LIMIT − used`) and thereafter tracks each chat response. The old UI-only counter/decrement simulation is gone.
- 402 `quota_exhausted` opens Task 23's existing `UpgradePrompt` (via the `isQuotaExhausted` helper Task 39 added), matching the Predictions screen / web TokenPurchaseModal pattern. 403/404 surface as inline error text. Failed sends append an inline "Barista couldn't answer" assistant bubble so the transcript stays coherent.
- Themed with `mobile/lib/theme.tsx` (Task 39 convention).

### 2. Coffee Cup Reader
- **CREATE `mobile/app/(tabs)/kundlis/[id]/coffee-reader.tsx`** — capture/pick an image via the new component, submit to Task 34's `POST /coffee-reading`, render the symbols list + summary (and the updated quota note). Quota → `UpgradePrompt`; 422 (bad image) → friendly "JPEG or PNG under 5MB" message; 403/404 handled.
- **CREATE `mobile/components/coffee/ImageCaptureNative.tsx`** — `expo-image-picker` camera + library actions, JPEG/PNG constraint, preview + remove, memory-only URI handling (nothing persisted on device; the backend also never persists). `quality: 0.8` + `allowsEditing` keep typical captures under the 5MB server cap (server-side 422 remains the hard gate).
- **`mobile/lib/api.ts`** — added `postCoffeeReading` (multipart `FormData` via raw `fetch` so RN generates the multipart boundary; `requestJson` would set a JSON Content-Type) + `postAiChat` and their response types. 401 responses route through the existing `onUnauthorized` handler.

### 3. Native Chrome Parity
- **CREATE `mobile/lib/dossier.ts`** — faithful port of `frontend/lib/dossier.ts` (`buildDossierMarkdown`, `selectCurrentDasha`). Byte-identical Markdown output for identical inputs; mobile's `types/chart.ts` / `types/evaluate.ts` shapes are verbatim ports of the web shapes, so the data flowing in is the same.
- **CREATE `mobile/components/chrome/ExportDossierModalNative.tsx`** — same data assembly as web (kundli via `getKundli`, chart via `fetchChart`, last evaluate result from `mobile/lib/evaluate-store.ts` — the in-memory `Map` bridge, the RN analogue of web's `sessionStorage`; documented). Export path is native `Share.share()` (RN core `Share` API) instead of clipboard + `window.print()` — the system share sheet covers copy/Files/print/email natively; web's print-to-PDF has no RN equivalent and adding a PDF dependency was ruled out by the plan.
- **CREATE `mobile/app/design-system.tsx`** — top-level route rendering all 4 themes' tokens LIVE from `mobile/lib/theme.tsx` (color swatches, typography samples, radii) — the native counterpart of web's `DesignSystemModal.tsx` (same underlying token data). Web-only concepts adapted: typography samples use the platform `TYPOGRAPHY` roles; the web elevation/box-shadow block is omitted (RN elevation is not portable across themes — documented in the file).

### 4. Wiring / routes
- `mobile/app/(tabs)/kundlis/_layout.tsx`: registered `[id]/coffee-reader`.
- `mobile/app/_layout.tsx`: registered top-level `design-system` route (token-guarded, with header).
- `mobile/app/(tabs)/kundlis/[id]/index.tsx`: added "Coffee Cup Reader" link.
- `mobile/app/(tabs)/kundlis/index.tsx`: added "Design System" chrome link next to the theme switcher.
- `mobile/package.json`: added `expo-image-picker` + `expo-sharing` (via `npx expo install`, SDK-57-matched versions). `app.json`: `expo-sharing` config plugin added by the install.

## Verification
- `npx tsc --noEmit` — clean.
- `npx expo lint` — clean (0 errors, 0 warnings after fixes).
- `npx expo export --platform ios` — successful bundle; `dist/` artifact deleted afterward.
- Acceptance criteria verified by code inspection against the backend routers (`ai_chat.py`, `coffee_reading.py`) and the web counterparts (`dossier.ts`, `DesignSystemModal.tsx`, `ExportDossierModal.tsx`); dossier port is line-for-line logic-identical to web.

**Could NOT verify without a simulator (Expo Go convention, per plan):** actual end-to-end chat/reply rendering, the real 402 flow rendering `UpgradePrompt`, camera/photo-library permission prompts, multipart upload over the network, and the iOS/Android share sheet appearance. All logic paths are exercised by typecheck/lint only.

## Deviations
- The dispatch summary said the quota helper "includes quota_exhausted in detail" — confirmed: `ai_quota.py` sets `detail = {"error": "quota_exhausted"}`, and `isQuotaExhausted` stringifies `detail`, so the existing helper works unchanged. No deviation.
- Design System screen omits the web modal's elevation/box-shadow section (no portable RN equivalent) and samples platform typography rather than per-theme webfonts — documented adaptations, consistent with `mobile/lib/theme.tsx`'s existing approach.
- Dossier ported as a standalone copy rather than shared: no cross-platform shared-lib convention exists (`@/` aliases differently per app); a faithful, documented port is the plan-sanctioned alternative.
- `expo-sharing` was installed (and its config plugin added to `app.json`) during a first-pass import before I settled on React Native's core `Share` API; the final code uses core `Share`, and the package/plugin remain as harmless, available-for-future-use additions. Noted rather than churned.

## Out-of-scope discoveries / follow-ups (not acted on)
- `fetchChart`'s documented BOLA/IDOR gap (mobile calls FastAPI directly; no ownership check) is inherited by the dossier's chart fetch — already scheduled as plan.md's Task 38/38-adjacent fix; unchanged by this task.
- `ChatInterface.tsx` and `UpgradePrompt.tsx` still use hardcoded colors from Task 23 (not themed) — out of scope here; noted as a Task 39-style reskin follow-up if desired.
- `FREE_AI_QUESTION_LIMIT` (10) is now only used for the initial "N free questions left" derivation before the first real response arrives; the server's `free_questions_remaining` takes over after that. Fine as-is, but the constant's docstring in `lib/config.ts` still describes the old client-side simulation — cosmetic doc drift, not fixed to avoid touching Task 22/23 record surfaces.

## Fix Iteration 2

**Commit:** `e6376e4` — "Fix review findings for Task 40: wire Export Dossier entry, iOS permissions, theming + size check, drop unused expo-sharing"
**Addresses:** review iteration 1 (`task-40-review-iter-1.md`), all 1 Critical + 4 Important findings.

### Changes

1. **Critical #1 — Export Dossier entry point wired.** `mobile/app/(tabs)/kundlis/[id]/index.tsx` now renders an "Export Dossier" `TouchableOpacity` (`testID="export-dossier-button"`, themed per Task 39 convention) plus the `ExportDossierModalNative` with the current kundli id — mirroring web's `ExportDossierButton` placement on the kundli detail page. Modal component itself was already correct; no changes needed to it.

2. **Important — iOS permission strings.** `mobile/app.json` `ios.infoPlist` now includes `NSCameraUsageDescription` ("camera to capture a photo of a coffee cup for a reading") and `NSPhotoLibraryUsageDescription` ("select a coffee cup photo from your photo library for a reading").

3. **Important — hardcoded colors in `ImageCaptureNative.tsx`.** Converted to `getStyles(theme)` via `useTheme()` (Task 39 convention): `#888` → `theme.colors.border`, `#0001` → `theme.colors.surfaceMuted`, `#c0392b` (×2) → `theme.colors.danger`. Also added `theme.colors.foreground` to `buttonText`/`hint` for full palette consistency.

4. **Important — client-side size check.** `ImageCaptureNative` now exports `MAX_IMAGE_BYTES = 5 * 1024 * 1024` and rejects a picked/captured asset with `asset.fileSize > MAX_IMAGE_BYTES` before it is accepted (and thus before upload), with the message "Image is too large — the limit is 5MB. Please pick a smaller file." — mirroring web's `ImageUploader.tsx`. (`asset.fileSize` is optional in the picker's types, hence the `typeof` guard.)

5. **Important — `expo-sharing` removed.** `npm uninstall expo-sharing` (package.json + package-lock.json) and its `"expo-sharing"` plugin entry removed from `mobile/app.json`. Code already uses RN core `Share.share()`.

### Verification

```
cd mobile && npx tsc --noEmit     # exit 0
cd mobile && npx expo lint        # exit 0
cd mobile && npx expo export --platform ios  # exit 0; dist/ removed
```

### Deviations

None. No out-of-scope files touched: changes limited to `mobile/app/(tabs)/kundlis/[id]/index.tsx`, `mobile/components/coffee/ImageCaptureNative.tsx`, `mobile/app.json`, `mobile/package.json`, `mobile/package-lock.json`.
