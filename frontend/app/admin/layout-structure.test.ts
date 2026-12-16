/**
 * Task 44 fix-iteration regression test (review iteration 1, Critical #1).
 *
 * `/admin/login` must NOT be nested under the guarded admin layout:
 * `app/admin/(panel)/layout.tsx` redirects to `/admin/login` when the
 * admin-UI session is missing, so a login page under the same layout would
 * produce an infinite redirect loop. The guarded layout therefore lives in
 * the `(panel)` route group (URLs unchanged), with the login page directly
 * under `app/admin/`.
 *
 * This is a static structure check (no server render available in the
 * node jest environment) so the loop cannot silently reappear via a future
 * file move.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ADMIN_DIR = join(__dirname, ".");

function listFiles(dir: string): string[] {
  return readdirSync(dir).filter((entry) => {
    const entryPath = join(dir, entry);
    return statSync(entryPath).isFile();
  });
}

describe("admin route-group structure (login outside the guarded layout)", () => {
  test("the guarded layout lives inside the (panel) route group, not app/admin directly", () => {
    const adminDirFiles = listFiles(ADMIN_DIR);
    expect(adminDirFiles).not.toContain("layout.tsx");
    expect(existsSync(join(ADMIN_DIR, "(panel)", "layout.tsx"))).toBe(true);
  });

  test("the login page is directly under app/admin (not inside the guarded route group)", () => {
    expect(existsSync(join(ADMIN_DIR, "login", "page.tsx"))).toBe(true);
    expect(existsSync(join(ADMIN_DIR, "(panel)", "login"))).toBe(false);
  });

  test("every guarded admin page is under the (panel) route group", () => {
    const guardedPages = [
      "page.tsx",
      "categories/page.tsx",
      "condition-types/page.tsx",
      "deployment/page.tsx",
      "rules/page.tsx",
      "users/page.tsx",
      "subscription-plans/page.tsx",
      "credit-packs/page.tsx",
      "discount-codes/page.tsx",
      "settings/page.tsx",
      "verify/page.tsx",
      "three-d-chart/page.tsx",
      "transit-timeline/page.tsx",
      "research-lab/page.tsx",
    ];
    for (const page of guardedPages) {
      expect(existsSync(join(ADMIN_DIR, "(panel)", page))).toBe(true);
    }
  });

  test("the guarded navigation includes Research Lab moderation", () => {
    const layout = require("node:fs").readFileSync(join(ADMIN_DIR, "(panel)", "layout.tsx"), "utf8");
    expect(layout).toContain('href: "/admin/research-lab"');
  });

  test("the guarded layout source contains the admin-UI session redirect guard", () => {
    const layout = require("node:fs").readFileSync(
      join(ADMIN_DIR, "(panel)", "layout.tsx"),
      "utf8",
    );
    expect(layout).toContain('redirect("/admin/login")');
  });
});
