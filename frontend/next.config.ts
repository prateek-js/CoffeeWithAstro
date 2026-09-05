import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emit `.next/standalone` (a self-contained server bundle with only the
  // traced `node_modules` it actually needs). Required by the Cloud Run
  // image in `Dockerfile`, which runs `node server.js` from that directory
  // instead of `next start`.
  //
  // Skipped on Vercel: their builder produces its own output format and
  // ignores this option, but Vercel and Cloud Run are deployed in parallel
  // right now, and this project has already lost two deploys to Vercel
  // packaging quirks (the "Other" framework preset emitting `output: []`,
  // and Next 15.5 edge middleware). `VERCEL=1` is set during their build,
  // so this leaves the Vercel path byte-identical to before Cloud Run
  // existed. Drop the ternary once Vercel is retired.
  output: process.env.VERCEL ? undefined : "standalone",

  // `jose` (v6) ships ESM-only with no CJS build. Next.js's own build
  // already handles this fine, but `next/jest`'s default
  // `transformIgnorePatterns` only exempts packages listed here, so
  // `lib/backend-token.test.ts` (which imports `jose` both directly and
  // transitively via `lib/backend-token.ts`) needs this to parse under Jest.
  transpilePackages: ["jose"],
};

export default nextConfig;
