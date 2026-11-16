import { readFileSync } from "fs";
import path from "path";

import { CONSULTATION_PACKAGES } from "@/lib/contact-config";

const sql = readFileSync(
  path.join(
    process.cwd(),
    "prisma/migrations/0018_consultation_packages/migration.sql",
  ),
  "utf8",
);

const esc = (value: string) => value.replace(/'/g, "''");

describe("0018_consultation_packages migration seed", () => {
  it("creates the consultation_packages table", () => {
    expect(sql).toContain('CREATE TABLE "consultation_packages"');
    expect(sql).toContain('"includes" TEXT[] NOT NULL');
  });

  it.each(CONSULTATION_PACKAGES.map((pkg, position) => [pkg.id, pkg, position] as const))(
    "seeds %s with its current text, price and position",
    (_id, pkg, position) => {
      expect(sql).toContain(`'${esc(pkg.id)}'`);
      expect(sql).toContain(`'${esc(pkg.title)}'`);
      expect(sql).toContain(`'${esc(pkg.duration)}'`);
      expect(sql).toContain(`'${esc(pkg.scope)}'`);
      expect(sql).toContain(`'${esc(pkg.summary)}'`);
      for (const point of pkg.includes) {
        expect(sql).toContain(`'${esc(point)}'`);
      }
      const row = sql
        .split("\n")
        .find((line) => line.includes(`'${esc(pkg.id)}'`));
      expect(row).toBeDefined();
      expect(row).toContain(`${pkg.priceInr}, ${position},`);
    },
  );

  it("seeds prices in order 250, 502, 502, 1006, 2005", () => {
    expect(CONSULTATION_PACKAGES.map((pkg) => pkg.priceInr)).toEqual([
      250, 502, 502, 1006, 2005,
    ]);
  });
});
