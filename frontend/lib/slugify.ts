/**
 * Derives a URL/DB-safe slug from a display name, for admin-created
 * condition types and categories (both `ConditionType.slug` and
 * `Category.slug` are `@unique` in `frontend/prisma/schema.prisma`, and
 * FastAPI's `ConditionTypeCreate`/`CategoryCreate` schemas require a
 * non-empty `slug` string). Task 17's own acceptance criteria only
 * describe a "name" input for these forms (plan.md's `ConditionTypeForm`
 * description: "name input and a JSON textarea for `paramSchema`") — no
 * separate slug field — so the slug is derived client-side from the name
 * rather than asking the admin to type one.
 *
 * Lowercases, replaces runs of non-alphanumeric characters with a single
 * hyphen, and trims leading/trailing hyphens. Not guaranteed unique — a
 * collision surfaces as whatever error FastAPI/SQLAlchemy raises for a
 * duplicate unique-constraint value, which the calling form surfaces via
 * its generic "failed to create" error message.
 */
export function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
