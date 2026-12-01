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
 *   - `dark:bg-`, `dark:border-`, `dark:text-`, `dark:hover-`
 *     (per-component light/dark pairs instead of the theme tokens, which
 *     already resolve per theme)
 *   - `text-red-`, `bg-red-` (hardcoded palette colours instead of
 *     `text-danger` / the danger surface tokens)
 *   - `text-white` (hardcoded text colour instead of a foreground token —
 *     on token surfaces `text-foreground`/`text-primary-foreground` are the
 *     theme-aware equivalents)
 *   - `bg-foreground` + `text-background` — FILE-scoped: the old
 *     hand-rolled "primary button" one-off fails when both appear anywhere
 *     in the same file, even on different lines (the adjacency-only check
 *     was trivially evaded by splitting the pair across className lines).
 *     `bg-foreground` or `text-background` alone with other tokens is fine.
 *   - `const inputClass`, `const buttonClass`
 *     (the per-page one-off style-string constants the kit replaces)
 */
import { readFileSync, readdirSync } from "node:fs";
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
  { name: "dark:hover-", regex: /dark:hover-/ },
  { name: "text-red-", regex: /text-red-/ },
  { name: "bg-red-", regex: /bg-red-/ },
  { name: "text-white", regex: /text-white/ },
  { name: "const inputClass", regex: /const inputClass/ },
  { name: "const buttonClass", regex: /const buttonClass/ },
];

/**
 * Pattern PAIRS that fail when BOTH members appear anywhere in the same
 * file, even on different lines — line-based matching can't catch the pair
 * split across a multi-line className. Each match reports the lines the
 * two halves sit on.
 */
const FILE_SCOPED_PATTERN_PAIRS: { name: string; regexes: [RegExp, RegExp] }[] = [
  {
    name: "bg-foreground + text-background in one file",
    regexes: [/bg-foreground/, /text-background/],
  },
];

/**
 * Pages and components still allowed to carry the banned patterns. EMPTY
 * since Task 9 of the admin portal UI cleanup: every admin file has been
 * converted to the shared kit's token styling, so any banned pattern
 * anywhere under `app/admin/` or `components/admin/` now fails this guard.
 * Keep it empty — add kit components instead of per-page styles.
 */
const STYLE_GUARD_ALLOWLIST: string[] = [];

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

/** Line numbers in `filePath` matching each of `regexes`, in list order. */
function findPairLines(filePath: string, regexes: [RegExp, RegExp]): number[] {
  const lines = readFileSync(filePath, "utf8").split("\n");
  return regexes.map((regex) => {
    const index = lines.findIndex((line) => regex.test(line));
    return index === -1 ? -1 : index + 1;
  });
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
      for (const { name, regexes } of FILE_SCOPED_PATTERN_PAIRS) {
        const [firstLine, secondLine] = findPairLines(filePath, regexes);
        if (firstLine !== -1 && secondLine !== -1) {
          violations.push(
            `${relative}:${firstLine},${secondLine} — banned pattern pair "${name}"`,
          );
        }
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
