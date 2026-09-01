# Task 40 Review — Iteration 2

**Fix commit:** `e6376e4` — "Fix review findings for Task 40: wire Export Dossier entry, iOS permissions, theming + size check, drop unused expo-sharing"
**Base (iter 1):** `3919dee`
**Verdict:** APPROVE

## Scope Check

`git diff 3919dee e6376e4 --stat` touches exactly 5 files, all under `mobile/`:

- `mobile/app.json` (+permissions, −expo-sharing plugin entry)
- `mobile/app/(tabs)/kundlis/[id]/index.tsx` (+Export Dossier entry)
- `mobile/components/coffee/ImageCaptureNative.tsx` (theming + size gate)
- `mobile/package.json` / `mobile/package-lock.json` (−expo-sharing)

No backend files, no `frontend/` files, no `.polaris/` files, no fidelity/spec-inspector port — confirmed via `git diff 3919dee e6376e4 --stat -- backend frontend` (empty).

## Iter-1 Findings — Independent Verification

### Critical #1 — ExportDossierModalNative unreachable: FIXED

Traced the full user path in `mobile/app/(tabs)/kundlis/[id]/index.tsx`:

1. App launch → tab route `(tabs)/kundlis` → push `kundlis/[id]` (the detail screen).
2. The detail screen fetches the kundli; once loaded (past the loading/error guards), a themed `TouchableOpacity` with `testID="export-dossier-button"` labeled "Export Dossier" renders inside the ScrollView, between the nav links and Delete — placement mirroring web's `ExportDossierButton` on `frontend/app/dashboard/kundlis/[id]/page.tsx`.
3. `onPress` sets `exportOpen=true`; `ExportDossierModalNative` is mounted with `kundliId={kundli.id}` (the real, freshly-fetched kundli id — not a route param passed blind), `isOpen={exportOpen}`, `onClose`.
4. Inside the modal (`ExportDossierModalNative.tsx`): `useEffect` on `[isOpen, load]` triggers `load()` only when open; `load()` calls `getKundli(token, kundliId)` (ownership-checked), `fetchChart(token, kundliId)`, and `getEvaluateResult(kundliId)` from the evaluate-store bridge, then `buildDossierMarkdown(...)`; the ready state renders a themed `Modal` with a Share button whose handler calls `Share.share({ message: state.markdown })` (line 124). The full path launch → detail → Export Dossier → share sheet is real and wired.

The dossier data assembly path is unchanged from iter 1 (the modal file was not modified in this fix commit; only its caller was added), so the iter-1-verified parity (web-identical `buildDossierMarkdown`, `{"dashas": [...]}` wrapper handling, evaluate-store bridge) carries over unchanged.

### Important #2 — iOS permission strings: FIXED

`mobile/app.json` `ios.infoPlist` now contains `NSCameraUsageDescription` and `NSPhotoLibraryUsageDescription`, sensibly worded (coffee-cup capture / photo library for a reading). Appropriate for the `expo-image-picker` flows in `ImageCaptureNative.tsx`.

### Important #3 — hardcoded colors in ImageCaptureNative: FIXED

`grep -n '#[0-9a-fA-F]\{3,8\}' mobile/components/coffee/ImageCaptureNative.tsx` returns zero matches. Styles moved to `getStyles(theme: Theme)`; `#888`→`theme.colors.border`, `#0001`→`theme.colors.surfaceMuted`, both `#c0392b`→`theme.colors.danger`, plus `theme.colors.foreground` on `buttonText` and `hint`. `useTheme()` is called at the top of the component, so all 4 themes now apply.

### Important #4 — client-side size check: FIXED

`MAX_IMAGE_BYTES = 5 * 1024 * 1024` exported from `ImageCaptureNative.tsx`; in the picker completion callback the guard runs **after** `result.assets[0]` is read and **before** `setImage(...)` (acceptance) and before any upload can happen — reasoning the flow: `launchImageLibraryAsync`/`launchCameraAsync` → cancelled short-circuit → `asset` → `asset.fileSize > MAX_IMAGE_BYTES` → `setPickError(...)` and early return, so an over-cap image is never stored in state and never reaches the multipart upload in `coffee-reader.tsx`. The check is guarded with `typeof asset.fileSize === "number"`, so platforms that omit `fileSize` degrade to the server 422 path rather than falsely rejecting. Error message matches the friendly wording convention.

### Important #5 — expo-sharing removed: FIXED

`grep -rn "expo-sharing"` across `mobile/package.json`, `mobile/package-lock.json`, `mobile/app.json` and all ts/tsx sources: zero hits (lockfile diff shows the 17-line removal). The `"expo-sharing"` plugin entry is removed from `app.json` plugins. Code uses RN core `Share.share()`, as verified above.

## Verification (re-run)

```
cd mobile && npx tsc --noEmit            # exit 0
cd mobile && npx expo lint               # exit 0
cd mobile && npx expo export --platform ios  # exit 0; iOS hbc bundle (2.8MB, 1291 modules) produced; dist/ removed afterward
```

## Regression Check (iter-1 approved surface)

The fix commit does not touch `ai-chat.tsx`, `coffee-reader.tsx`, `mobile/lib/api.ts`, `mobile/lib/dossier.ts`, `ExportDossierModalNative.tsx`, `ImageUploader` counterparts, or any backend router — so `postAiChat` request shape, 402→`UpgradePrompt` via `isQuotaExhausted`, counter-on-failure behavior, coffee multipart contract, and dossier port parity are unregressed by inspection of the diff. The kundli detail screen's only changes are the additive export button + modal mount; the existing links list, delete flow, and styles are untouched.

## New Findings

None at Critical or Important level.

### Suggestions

- `mobile/app/(tabs)/kundlis/[id]/index.tsx` — the Export Dossier button is only reachable after a successful kundli fetch (inside the loaded branch), which is correct, but unlike the nav links it is not in the `links` array; a future maintainer adding actions should consolidate. Cosmetic.
- `mobile/components/coffee/ImageCaptureNative.tsx` — when `asset.fileSize` is absent (platform-dependent), the size gate silently skips; a comment already documents the intent, but a dev-mode warning could help catch regressions. Cosmetic.

## Requirements Check (Acceptance Criteria, updated from iter 1)

- [x] AC 1 — real AI chat: unchanged, unregressed.
- [x] AC 2 — 402 → UpgradePrompt: unchanged, unregressed.
- [x] AC 3 — Coffee upload contract + client-side 5MB gate now present and enforced before upload.
- [x] AC 4 — Design System screen + **Export Dossier now reachable by a real user path** via the kundli detail screen; `Share.share()` fires with the assembled markdown.

## Conclusion

All 1 Critical and 4 Important findings from iteration 1 are independently verified as fixed, scope is clean, and all three verification commands pass. APPROVE.
