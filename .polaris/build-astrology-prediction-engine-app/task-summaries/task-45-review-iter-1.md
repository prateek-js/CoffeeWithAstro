# Task 45 Review — Iteration 1

**Commit:** `718457c` — Mobile biometric login with secure refresh-token path
**Date:** 2026-09-03
**Reviewer:** adversarial review, full scope bounded to Task 45

## Verdict
REQUEST_CHANGES

## Summary
The refresh-token architecture itself is sound and well-reasoned (typ claim, no role claim, DB role re-read, rotation), and the biometric gate/fallback/cleanup flows are correct. However, the enable path is broken end-to-end: the mobile client never sends `includeRefreshToken: true` to `mobile-token`, so a refresh token is never returned, and even if it were, the persisted `biometricEnabled` flag is never set — the launch-time gate can never activate. As shipped, the feature is a silent no-op and AC 1 cannot be met.

## Verification
- Frontend `npx tsc --noEmit`: PASS
- Frontend jest: PASS — 38 suites / 265 tests (includes the 12 new/extended tests)
- Mobile `npx tsc --noEmit`: PASS
- Mobile `npx expo lint`: PASS (exit 0, clean)
- Mobile `npx expo export`: NOT_RE-RUN (summary claims pass; export is a bundling check, no bearing on the two findings below)

## Deviation Classification (scrutiny point 1)
The auto-fix classification is **properly done, and does not warrant ESCALATE**. The plan's own file guidance — "MODIFY: mobile auth/session storage to persist refresh material in secure storage" — presupposed refresh material that Task 22 deliberately never shipped. There was no way to satisfy the AC without creating refresh material, so this is a fix-in-place of a spec gap, not an architecture change contrary to the plan. The added surface is frontend-only (no backend files touched), defensive by design, well documented, and the deviation is fully disclosed with rationale in the summary and in code comments. The residual design tradeoff (stateless 30-day refresh JWT, no server-side revocation list, rotation not atomic) is explicitly documented rather than hidden — that is a Suggestion-level tradeoff for a human to ratify, not a plan failure.

## Security of the refresh path (scrutiny point 2)
- **Access-token replay**: verified safe. `mobile/...` refresh tokens carry `typ: "mobile-refresh"` and no `role`. Every consumer rejects them: `backend/app/auth.py:94-95` 401s when `role` is absent; `frontend/lib/resolve-session.ts:60-61` requires a string `role`. Conversely the refresh route requires `payload.typ === "mobile-refresh"` (`route.ts:60`), and access tokens never set `typ` (`signBackendToken` claims: `role`, `sub`, `iat`, `exp`, `jti`) — an access token cannot be replayed to the refresh route. Confirmed by an access-token-replay rejection test in `route.test.ts`. SOUND.
- **Refresh endpoint authentication**: it authenticates by possession of the signed refresh JWT itself (shared-secret HS256 verify + typ + sub + DB existence re-read). This is standard bearer-refresh semantics. The 400/401 surface follows mobile-token conventions. SOUND.
- **Rotation**: not atomic — old refresh token remains valid until natural 30-day expiry. This is documented in code and in the summary ("best-effort single-use rotation"). A stolen refresh token therefore grants access-token minting for up to 30 days with no revocation path beyond account deletion. Documented tradeoff; see Suggestion.
- **Role at mint vs refresh**: correct — refresh route re-reads `user.role` from the DB (`route.ts:70-86`) rather than trusting any frozen claim; deleted user fails closed 401. SOUND.

## Biometric flow (scrutiny point 3)
- Gate renders before authenticated screens: `_layout.tsx` returns `<BiometricUnlockGate />` before the `Stack` while `biometricGateActive`; `Stack.Protected guard={!token}` also backstops. SOUND in structure.
- Failure/cleanup paths: `unlockWithBiometrics` 401 → wipes biometric material + stored session + resolves gate; network error → keeps material, gate stays up with retry — no stranded state. Fallback button calls `disableBiometricUnlock()` then `signIn()`. SOUND.
- Disable: `clearBiometricMaterial()` deletes both secure-store keys; signOut and session-expiry also clear material. SOUND.
- app.json: `expo-local-authentication` plugin with a purpose-specific `faceIDPermission` string — Task 40 discipline honored. SOUND.

## Findings

### Critical
- **mobile/lib/auth.tsx:242** (`exchangeGoogleIdToken`): the request body is `JSON.stringify({ idToken })` — it never sends `includeRefreshToken: true`, even when `wantRefreshToken` is set. The server route (`frontend/app/api/auth/mobile-token/route.ts:137`) only mints a refresh token when `body.includeRefreshToken === true`. So `body.refreshToken` is always `undefined` on the enable flow, the `.then` branch's `wantRefresh && body.refreshToken` condition is always false, and **no refresh token is ever persisted**. `enableBiometricUnlock` returns `true` regardless (it only awaits `signIn()`, which swallows its own errors into `setError`), so the toggle reports success while the feature is inert. AC 1 cannot be met as shipped.
- **mobile/lib/auth.tsx** (enable path + restore path): the secure-store `biometricEnabled` flag is never persisted. `setBiometricEnabled()` from `mobile/lib/biometrics.ts:45` is exported but **never imported/called anywhere** — only the in-memory `setBiometricEnabled` state setter is used (lines 154–353). On enable success only `setBiometricRefreshToken` is written; the launch-restore path (`auth.tsx:200`) reads `isBiometricEnabled()` from secure store, which will always be `false`, so `hasBiometricMaterial` is never true and **the biometric gate can never activate** — even if the first bug were fixed. This directly breaks AC 1 (prompt before authenticated screens after relaunch). The summary's description of the persisted flag ("persisted separately from the token so the unlock gate can distinguish...") does not match the code.

### Important
- **mobile/lib/auth.tsx:421-423** (`enableBiometricUnlock`): returns `true` unconditionally after `await signIn()`, regardless of whether the sign-in actually succeeded (`signIn` resolves after cancellation/failure and reports via `error`). The toggle consequently shows no failure message on cancelled/failed sign-in and leaves the Switch in a state that may not reflect reality. Fix together with the Critical items (return success only when refresh material was actually persisted).
- **mobile/lib/auth.tsx:206-210** (restore path comment): the comment claims the gate "calls unlockWithBiometrics() on mount (its own 'unlock' tap)" — it does neither; the gate requires an explicit tap. Also note the plan wording is "app presents the biometric prompt before any authenticated screen": as implemented the user must tap "Unlock with biometrics" first, which satisfies the spirit (gate before any authenticated screen) but is a tap-to-prompt, not an automatic prompt. Confirm this interpretation is acceptable or auto-prompt on gate mount.

### Suggestions
- Refresh-token rotation is best-effort (old token valid until 30-day expiry, no revocation list). The design is documented, but consider a jti blocklist or shortening the TTL before this becomes the account-recovery story; ratify the stateless-refresh tradeoff explicitly at plan level.
- `BiometricSettingsToggle`: hint text uses `opacity: 0.7` while `message` uses `theme.colors.danger` — consistent with repo theming; the busy-Switch coexistence noted in the summary is acceptable as stated.
- `mobile/app.json` Face ID string is good; consider an equivalent `NSFaceIDUsageDescription` review note for Android parity (no action needed for this task).

## Requirements Check (ACs from plan.md Task 45)
- [ ] AC 1 (biometric prompt before authenticated screens after enable + relaunch): **UNMET** — enable path never persists refresh material (both Critical findings), so the gate never activates.
- [x] AC 2 (failure/unenrolled fallback without crash/dangling state): MET structurally — fallback button + failure cleanup paths are correct; unverifiable on-device (Expo Go convention, honestly documented).
- [ ] AC 3 (disable removes stored secure-session material): MET in the disable path (`clearBiometricMaterial`), though the flag was never persisted in the first place (see Critical #2) so there is nothing to remove in practice until the enable bugs are fixed.
- [x] AC 4 (`npx tsc --noEmit` + `npx expo lint` pass; app.json permission strings): MET — both re-run clean in this review; faceIDPermission present.

## Requirements for the fix cycle
1. Send `includeRefreshToken: wantRefresh` in `exchangeGoogleIdToken`'s request body (and thread the flag through to it).
2. Persist the secure-store `biometricEnabled` flag (call `setBiometricEnabled(true)` from `biometrics.ts`) on successful enable, and keep it in sync with `clearBiometricMaterial`.
3. Make `enableBiometricUnlock` return success only when refresh material was actually persisted.
4. Decide/confirm whether the gate should auto-prompt on mount vs. tap-to-prompt (plan wording says "presents the biometric prompt").

Both Critical findings are implementation bugs within a sound design — REQUEST_CHANGES, not ESCALATE.
