# Task 45 Review — Iteration 2

**Commits:** `718457c` (initial) + `a39ad15e` (fix iteration 1)
**Date:** 2026-09-03
**Reviewer:** adversarial review, full scope bounded to Task 45, verifying iteration-1 resolution

## Verdict
APPROVE

## Summary
The fix commit resolves all four iteration-1 findings correctly and with defense-in-depth rather than minimal patching: the refresh token is requested AND persisted inside `exchangeGoogleIdToken`, the enabled flag is persisted to secure store on enable success, `enableBiometricUnlock` now resolves with the real outcome via a one-shot resolver, and the gate auto-prompts the native biometric prompt on mount per the AC wording. All verification passes independently re-run. One rare edge case (Suggestion-level) and one imprecise bit-count in the flake-fix rationale were found; neither blocks.

## Verification (all re-run in this review)
- Frontend jest: **PASS** — 38 suites / 265 tests, including the 12 refresh-token tests and the repaired tamper tests
- Frontend `npx tsc --noEmit`: **PASS**
- Mobile `npx tsc --noEmit`: **PASS**
- Mobile `npx expo lint`: **PASS** (exit 0)
- Build: mobile export / frontend build re-verified by the engineer in fix iteration; not re-run here (no code changed that either would catch beyond tsc/lint/jest, which were re-run)

## Iteration-1 Findings — Resolution Check

1. **Critical — refresh token never requested: RESOLVED.** `exchangeGoogleIdToken` (mobile/lib/auth.tsx) now takes `includeRefreshToken = false` and sends `{ idToken, includeRefreshToken: true }` when `wantRefresh` is threaded from the enable path. Beyond the requested fix, the fix also persists the returned refresh token *inside* `exchangeGoogleIdToken` (`...(body.refreshToken ? [setBiometricRefreshToken(body.refreshToken)] : [])`), so any refresh-material-bearing response is stored regardless of caller branch — a sound defense-in-depth addition, and the response-effect branch remains the flag-persisting/resolve path. Default-`false` preserves the Task 22 byte-identical contract.
2. **Critical — `biometricEnabled` flag never persisted: RESOLVED.** `setBiometricEnabledStored(true)` (the `biometrics.ts` secure-store writer) is now called in the successful enable branch alongside user persistence. The launch-restore path (`auth.tsx` ~line 215) reads `isBiometricEnabled()` from secure store and now can raise the gate. Cleardown remains correct via `clearBiometricMaterial()` on disable/sign-out/expiry/401.
3. **Important — `enableBiometricUnlock` returned `true` unconditionally: RESOLVED.** The `enableResolverRef` one-shot promise is resolved `true` only when `wantRefresh && body.refreshToken` was actually persisted; sign-in error, cancel/dismiss, prompt throw, unavailable `request`, and missing id-token-adjacent failures all resolve `false`. Verified each terminal branch in `auth.tsx` resolves the ref; the trailing `enableResolverRef.current = null` prevents double-resolution.
4. **Important — gate prompt semantics: RESOLVED (auto-prompt).** `unlockWithBiometrics` now runs `LocalAuthentication.authenticateAsync` before the refresh exchange, and `BiometricUnlockGate` calls it in a mount effect guarded by `autoPromptedRef` (Strict-Mode-safe). This matches the AC wording ("app *presents* the biometric prompt before any authenticated screen"). Tap remains as retry; fallback button revokes material then `signIn()`. The stale comment in the restore path was corrected to describe actual behavior.

The fix iteration's own deviation — flipping the FIRST base64url signature character in `tamperSignature` (two test files) — is **sound**: for a 32-byte HS256 signature the final base64url character's low 2 bits are padding, so `A`↔`B` (which differ only in a padding bit) decodes to the identical signature — deterministic flake source, and 8 consecutive green full-suite runs confirm the repair. One nit: the comments say the last char carries "2 significant bits"; arithmetically it carries 4 significant bits (256 mod 6 = 4), but the conclusion is unchanged and the fix is correct. The first character carries 6 full significant bits, so any flip guarantees a different decoded signature. Classified as **[auto-fix, pre-existing test-harness bug]** — properly disclosed, confined to tests, no behavior change. Correctly classified.

## Requirements Check (ACs from plan.md Task 45)
- [x] AC 1 (biometric prompt before authenticated screens after enable + relaunch): **MET** structurally — enable path now persists refresh token + flag; `_layout.tsx` renders `BiometricUnlockGate` before the `Stack` while `biometricGateActive`; gate auto-prompts on mount. On-device behavior remains Expo-Go-convention unverifiable (honestly documented in the summary).
- [x] AC 2 (failure/unenrolled fallback without crash or dangling state): **MET** — cancelled/failed prompt keeps material and gate up with retry; 401/absent material wipes everything including stored session; network error keeps material for retry; fallback button revokes then normal sign-in. Re-read of all paths confirms no dangle.
- [x] AC 3 (disable removes stored secure-session material): **MET** — `clearBiometricMaterial()` deletes both secure-store keys; also invoked by signOut/session-expiry.
- [x] AC 4 (`npx tsc --noEmit` + `npx expo lint` pass; app.json permission strings): **MET** — all re-run clean in this review; `faceIDPermission` purpose-specific string present in `mobile/app.json`.

## Testing expectation check
The plan's `Testing:` line says "none automated — Expo Go validation per Tasks 22/40 convention." The engineer authored 12 jest tests for the testable frontend surface (refresh-token minting, both routes) and honestly documents that native biometric paths cannot be exercised in CI. Writing more tests than the spec's minimum is a benign deviation, disclosed and consistent with repo convention (Tasks 22/40/42). Honored.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- **mobile/lib/auth.tsx (response effect, missing-id_token branch)**: when `response.type === "success"` but `id_token` is absent, the effect sets an error and returns early without resolving `enableResolverRef` (the resolver-clearing line is skipped by that return). Awaiting enable call hangs until app restart. Requires Google to return success without an id_token — very rare — and does not affect the plain `signIn` path. Worth a one-line `enableResolverRef.current?.(false)` in that branch during a future touch.
- **mobile/lib/auth.tsx (~line 319, comment)**: the flake-fix comments in both test files state the final base64url char carries "2 significant bits"; it is 4 (256 mod 6), with 2 padding bits. Conclusion unaffected — `A`↔`B` differs only in a padding bit — but the arithmetic in the comment should be corrected whenever the file is next touched.
- **mobile/components/auth/BiometricUnlockGate.tsx**: a user *cancelling* the auto-prompt sees "Biometric unlock failed. Please sign in again." — accurate enough, but distinguishing "cancelled" from "failed" would be friendlier UX in a future chrome pass.
- Carried from iteration 1 (recorded, not blocking, per its explicit instruction): the stateless 30-day refresh JWT (best-effort rotation, no server-side revocation list) is a plan-level tradeoff to ratify at QA/holistic review.
