import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({
  // Path to the Next.js app, used to load next.config.js and .env files.
  dir: "./",
});

// Custom config is merged into the one next/jest generates (Next config,
// SWC transform, module extensions, etc.).
const config: Config = {
  testEnvironment: "node",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
  testPathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/node_modules/"],
  // See jest.setup.ts: polyfills `structuredClone` for the `jsdom` test
  // environment, which @dagrejs/dagre needs internally.
  setupFiles: ["<rootDir>/jest.setup.ts"],
};

const buildJestConfig = createJestConfig(config);

export default async function jestConfig() {
  const resolved = await buildJestConfig();
  resolved.transformIgnorePatterns = [
    "/node_modules/(?!(?:\\.bun/[^/]+/node_modules/)?jose/)",
    "^.+\\.module\\.(css|sass|scss)$",
  ];
  return resolved;
}
