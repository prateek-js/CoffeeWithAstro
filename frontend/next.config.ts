import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emit `.next/standalone` (a self-contained server bundle with only the
  // traced `node_modules` it actually needs). Required by the Cloud Run
  // image in `Dockerfile`, which runs `node server.js` from that directory
  // instead of `next start`. Harmless on Vercel, which ignores it.
  output: "standalone",

  // `jose` (v6) ships ESM-only with no CJS build. Next.js's own build
  // already handles this fine, but `next/jest`'s default
  // `transformIgnorePatterns` only exempts packages listed here, so
  // `lib/backend-token.test.ts` (which imports `jose` both directly and
  // transitively via `lib/backend-token.ts`) needs this to parse under Jest.
  transpilePackages: ["jose"],
};

export default nextConfig;
