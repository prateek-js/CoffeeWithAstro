/**
 * The admin style guard (Task 4 of the admin portal UI cleanup).
 *
 * Scans every non-test `.tsx` file under `app/admin/` and
 * `components/admin/` for the banned off-system styling patterns and fails
 * naming the file and line — except files listed in
 * `STYLE_GUARD_ALLOWLIST`, which are still allowed to match.
 *
 * The allowlist is deliberately SHRINKING: it also fails when an
 * allowlisted file no longer contains any banned pattern, so entries must
 * be removed as pages convert (Tasks 6-9) rather than rotting.
 *
 * Banned patterns (each checked separately as a regex on source lines):
 *   - `border-black/`, `border-white/`, `bg-black/`, `bg-white`
 *     (hardcoded light/dark surface colours instead of the surface tokens)
 *   - `dark:bg-`, `dark:border-`, `dark:text-`
 *     (per-component light/dark pairs instead of the theme tokens, which
 *     already resolve per theme)
 *   - `text-red-` (a hardcoded palette colour instead of `text-danger`)
 *   - `bg-foreground text-background` (adjacent, in one className string —
 *     the old hand-rolled "primary button" one-off)
 *   - `const inputClass`, `const buttonClass`
 *     (the per-page one-off style-string constants the kit replaces)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const FRONTEND_ROOT = join(__dirname, "..", "..");

const SCAN_ROOTS = [
  join(FRONTEND_ROOT, "app", "admin"),
  join(FRONTEND_ROOT, "components", "admin"),
];

const BANNED_PATTERNS: { name: string; regex: RegExp }[] = [
  { name: "border-black/", regex: /border-black\// },
  { name: "border-white/", regex: /border-white\// },
  { name: "bg-black/", regex: /bg-black\// },
  { name: "bg-white", regex: /bg-white/ },
  { name: "dark:bg-", regex: /dark:bg-/ },
  { name: "dark:border-", regex: /dark:border-/ },
  { name: "dark:text-", regex: /dark:text-/ },
  { name: "text-red-", regex: /text-red-/ },
  { name: "bg-foreground text-background", regex: /bg-foreground text-background/ },
  { name: "const inputClass", regex: /const inputClass/ },
  { name: "const buttonClass", regex: /const buttonClass/ },
];

/**
 * Pages and components still allowed to carry the banned patterns —
 * exactly the admin files that matched when the guard was introduced.
 * Remove an entry in the same commit that converts the file (Tasks 6-9).
 */
const STYLE_GUARD_ALLOWLIST: string[] = [
  "app/admin/(panel)/categories/page.tsx",
  "app/admin/(panel)/condition-types/page.tsx",
  "app/admin/(panel)/consultation-packages/page.tsx",
  "app/admin/(panel)/credit-packs/page.tsx",
  "app/admin/(panel)/discount-codes/page.tsx",
  "app/admin/(panel)/rules/page.tsx",
  "app/admin/(panel)/settings/page.tsx",
  "app/admin/(panel)/subscription-plans/page.tsx",
  "app/admin/(panel)/three-d-chart/page.tsx",
  "app/admin/(panel)/transit-timeline/page.tsx",
  "app/admin/(panel)/users/page.tsx",
  "components/admin/ConditionTypeForm.tsx",
  "components/admin/DeploymentHub.tsx",
  "components/admin/RuleVerifier.tsx",
  "components/admin/SchemaEditor.tsx",
];

function listTsxFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const entryPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTsxFiles(entryPath));
    } else if (entryPath.endsWith(".tsx") && !/\.test\./.test(entry.name)) {
      files.push(entryPath);
    }
  }
  return files;
}

function findMatches(filePath: string): { line: number; pattern: string; text: string }[] {
  const lines = readFileSync(filePath, "utf8").split("\n");
  const matches: { line: number; pattern: string; text: string }[] = [];
  lines.forEach((lineText, index) => {
    for (const { name, regex } of BANNED_PATTERNS) {
      if (regex.test(lineText)) {
        matches.push({ line: index + 1, pattern: name, text: lineText.trim() });
      }
    }
  });
  return matches;
}

function relativeToRoot(filePath: string): string {
  return filePath.slice(FRONTEND_ROOT.length + 1);
}

describe("admin style guard", () => {
  const scannedFiles = SCAN_ROOTS.flatMap((root) => listTsxFiles(root)).sort();

  it("scans a non-empty set of admin files", () => {
    expect(scannedFiles.length).toBeGreaterThan(0);
  });

  it("non-allowlisted admin files contain none of the banned patterns", () => {
    const violations: string[] = [];

    for (const filePath of scannedFiles) {
      const relative = relativeToRoot(filePath);
      if (STYLE_GUARD_ALLOWLIST.includes(relative)) {
        continue;
      }
      for (const match of findMatches(filePath)) {
        violations.push(
          `${relative}:${match.line} — banned pattern "${match.pattern}" in: ${match.text}`,
        );
      }
    }

    expect(violations).toEqual([]);
  });

  it("every allowlisted file still matches at least one banned pattern", () => {
    const staleEntries: string[] = [];
    const scannedRelative = new Set(scannedFiles.map(relativeToRoot));

    for (const relative of STYLE_GUARD_ALLOWLIST) {
      if (!scannedRelative.has(relative)) {
        staleEntries.push(`${relative} — allowlisted file no longer exists`);
        continue;
      }
      const matches = findMatches(join(FRONTEND_ROOT, relative));
      if (matches.length === 0) {
        staleEntries.push(
          `${relative} — no banned pattern left; remove it from STYLE_GUARD_ALLOWLIST`,
        );
      }
    }

    expect(staleEntries).toEqual([]);
  });

  it("the allowlist only names files that exist under the scan roots", () => {
    const scannedRelative = new Set(scannedFiles.map(relativeToRoot));
    const unknown = STYLE_GUARD_ALLOWLIST.filter((entry) => !scannedRelative.has(entry));

    // Covered more helpfully by the stale-entry test above; this pin keeps
    // typos in the list from slipping through as no-ops.
    expect(unknown).toEqual([]);
  });
});
