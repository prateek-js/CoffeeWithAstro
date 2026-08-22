/**
 * In-memory bridge between the "Run Rules" screen and the "Results" screen
 * (Task 23), mirroring the `sessionStorage` bridge
 * `frontend/types/evaluate.ts`'s doc comment describes for the equivalent
 * web flow (Task 16): the two screens are independent Expo Router routes,
 * and re-running `POST /evaluate` from the results screen on every visit
 * would either duplicate the (potentially expensive) backend evaluation
 * call or require re-encoding the divisional-chart selection into the route
 * params.
 *
 * React Native has no `sessionStorage`/`localStorage`. A plain module-level
 * `Map` gives the same *session-scoped* behavior here: it survives
 * navigation between screens within the current app process (both screens
 * import this same module instance), but — like `sessionStorage` — is gone
 * once the app is fully closed or reloaded. No new dependency (e.g.
 * `AsyncStorage`) is introduced, since nothing about this flow requires the
 * result to survive an app restart.
 */
import type { StoredEvaluateResult } from "@/types/evaluate";

const lastResultByKundli = new Map<string, StoredEvaluateResult>();

export function setEvaluateResult(kundliId: string, result: StoredEvaluateResult): void {
  lastResultByKundli.set(kundliId, result);
}

export function getEvaluateResult(kundliId: string): StoredEvaluateResult | null {
  return lastResultByKundli.get(kundliId) ?? null;
}
