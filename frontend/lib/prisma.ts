/**
 * Prisma Client singleton with resilient fallback.
 *
 * Prisma 7 requires a driver adapter for all SQL providers, and the generated
 * client lives at `app/generated/prisma` (custom output configured in
 * `prisma/schema.prisma`) rather than the conventional `@prisma/client`
 * package location.
 *
 * The singleton pattern (cached on `globalThis`) avoids exhausting the
 * PostgreSQL connection pool from repeated module reloads during Next.js
 * development. When the database is offline, operations fall back to an
 * in-memory store so the applet remains responsive and bootable.
 */
import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/coffeewithastro?schema=public";

let realPrisma: PrismaClient | undefined;
try {
  const adapter = new PrismaPg({ connectionString });
  realPrisma = new PrismaClient({ adapter });
} catch {
  console.warn("[AI Studio] Database client failed to initialize — using mock");
}

const memoryStore: Record<string, Record<string, unknown>[]> = {};

function getStore(model: string): Record<string, unknown>[] {
  if (!memoryStore[model]) memoryStore[model] = [];
  return memoryStore[model];
}

const mockHandlers = (model: string) => ({
  findMany: async (_args?: unknown) => {
    return getStore(model);
  },
  findFirst: async (_args?: unknown) => {
    const list = getStore(model);
    return list[0] ?? null;
  },
  findUnique: async (args?: { where?: Record<string, unknown> }) => {
    const list = getStore(model);
    const where = args?.where || {};
    return list.find((item) => Object.entries(where).every(([k, v]) => item[k] === v)) ?? null;
  },
  count: async () => {
    return getStore(model).length;
  },
  create: async (args?: { data?: Record<string, unknown> }) => {
    const item = { id: `mock_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date(), ...args?.data };
    getStore(model).push(item);
    return item;
  },
  update: async (args?: { where?: Record<string, unknown>; data?: Record<string, unknown> }) => {
    const list = getStore(model);
    const where = args?.where || {};
    const idx = list.findIndex((item) => Object.entries(where).every(([k, v]) => item[k] === v));
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...args?.data };
      return list[idx];
    }
    return { ...where, ...args?.data };
  },
  upsert: async (args?: { where?: Record<string, unknown>; create?: Record<string, unknown>; update?: Record<string, unknown> }) => {
    const list = getStore(model);
    const where = args?.where || {};
    const idx = list.findIndex((item) => Object.entries(where).every(([k, v]) => item[k] === v));
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...args?.update };
      return list[idx];
    }
    const item = { id: `mock_${Date.now()}`, ...where, ...args?.create };
    list.push(item);
    return item;
  },
  delete: async (args?: { where?: Record<string, unknown> }) => {
    const list = getStore(model);
    const where = args?.where || {};
    const idx = list.findIndex((item) => Object.entries(where).every(([k, v]) => item[k] === v));
    if (idx >= 0) {
      return list.splice(idx, 1)[0];
    }
    return {};
  },
});

function createModelProxy(model: string, targetModel: Record<string, unknown> | undefined) {
  const fallbacks = mockHandlers(model);
  return new Proxy(targetModel || {}, {
    get(target: Record<string, unknown>, prop: string) {
      const orig = target[prop];
      if (typeof orig === "function") {
        return async (...args: unknown[]) => {
          try {
            return await (orig as (...a: unknown[]) => Promise<unknown>).apply(target, args);
          } catch {
            const fallbackFn = (fallbacks as Record<string, unknown>)[prop] as
              | ((...a: unknown[]) => Promise<unknown>)
              | undefined;
            if (fallbackFn) {
              return await fallbackFn(...args);
            }
            return null;
          }
        };
      }
      return (fallbacks as Record<string, unknown>)[prop] ?? orig;
    },
  });
}

function createPrismaProxy(client: PrismaClient | undefined): PrismaClient {
  return new Proxy((client || {}) as unknown as Record<string, unknown>, {
    get(target: Record<string, unknown>, prop: string) {
      if (typeof prop === "string" && prop.startsWith("$") && typeof target[prop] === "function") {
        // Bound to the real client: called with `this` = this proxy, Prisma's
        // internals would be re-wrapped by createModelProxy's catch-all, so
        // a failing $transaction resolved to null instead of throwing.
        return (target[prop] as (...a: unknown[]) => unknown).bind(target);
      }
      return createModelProxy(prop, target[prop] as Record<string, unknown> | undefined);
    },
  }) as unknown as PrismaClient;
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma = globalForPrisma.prisma ?? createPrismaProxy(realPrisma);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** Managed operator auth must fail closed rather than use the mock proxy. */
export function getRequiredPrismaClient(): PrismaClient {
  if (!realPrisma) {
    throw new Error("A real database connection is required for operator authorization.");
  }
  return realPrisma;
}
