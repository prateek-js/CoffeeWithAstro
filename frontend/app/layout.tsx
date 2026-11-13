import type { Metadata } from "next";
import { Fraunces, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

import { auth } from "@/auth";
import { CosmicCanvasBackground } from "@/components/ui/CosmicCanvasBackground";
import { DEFAULT_THEME_NAME, isThemeName, type ThemeName } from "@/lib/design-tokens";
import { prisma } from "@/lib/prisma";
import { ThemeProvider } from "@/lib/theme-provider";

const displayFont = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const bodyFont = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const monoFont = JetBrains_Mono({
  variable: "--font-code",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "CoffeeWithAstro",
  description:
    "Astrology prediction engine combining Vedic birth charts, daily planetary transits, and morning mindfulness rituals.",
  openGraph: {
    title: "CoffeeWithAstro",
    description:
      "Astrology prediction engine combining Vedic birth charts, daily planetary transits, and morning mindfulness rituals.",
  },
};

/**
 * Resolves the signed-in user's stored theme preference server-side, or
 * `null` when there is none (unauthenticated visitor, or an authenticated
 * user who hasn't chosen one yet).
 *
 * This is what makes `RootLayout` below able to render `<html
 * data-theme="...">` with the CORRECT value in the very first server
 * response — before React hydrates, before `ThemeProvider`'s client-side
 * effects run at all. That's the plan.md Task 25 acceptance criterion
 * ("no flash of wrong theme on initial load for authenticated users"): a
 * client-only `useEffect` reading this from an API call would necessarily
 * render the default theme for one frame first, which is exactly the
 * flash this avoids.
 *
 * Wrapped in a `try/catch`: this runs inside the root layout, which wraps
 * every route in the app and (unlike every other layout/page) has no
 * `app/global-error.tsx` to recover from a thrown render error. A
 * transient `auth()`/Prisma failure here must degrade to the default
 * theme, not 500 the entire app for every visitor.
 */
async function resolveServerTheme(): Promise<ThemeName | null> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { themePreference: true },
    });

    return isThemeName(user?.themePreference) ? user.themePreference : null;
  } catch (error) {
    // `auth()` reads cookies/headers internally, and Next.js signals
    // "this route can't be statically prerendered" (e.g. during `next
    // build`) by throwing a special error carrying a `digest` such as
    // `DYNAMIC_SERVER_USAGE`. That's framework control flow, not a real
    // failure — it must be rethrown so Next's own bailout machinery (not
    // ours) handles it, rather than being logged as an error and masked
    // here. Only a genuine failure (Postgres down, `auth()` itself
    // throwing for a real reason, etc.) should fall through to the
    // default-theme fallback below.
    if (isNextInternalControlFlowError(error)) {
      throw error;
    }

    console.error("resolveServerTheme: falling back to default theme after error", error);
    return null;
  }
}

/**
 * Next.js uses thrown errors carrying a string `digest` (e.g.
 * `DYNAMIC_SERVER_USAGE`, `NEXT_REDIRECT`, `NEXT_NOT_FOUND`) as internal
 * control flow for things like `redirect()`, `notFound()`, and static/
 * dynamic rendering bailout. A blanket `try/catch` around `auth()` would
 * otherwise swallow these and break that machinery.
 */
function isNextInternalControlFlowError(error: unknown): boolean {
  if (!(error instanceof Error) || !("digest" in error)) {
    return false;
  }

  const digest = (error as { digest?: unknown }).digest;
  if (typeof digest !== "string") {
    return false;
  }

  return digest.startsWith("NEXT_") || digest === "DYNAMIC_SERVER_USAGE";
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialTheme = await resolveServerTheme();

  return (
    <html lang="en" data-theme={initialTheme ?? DEFAULT_THEME_NAME}>
      <body
        className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable} font-sans antialiased`}
      >
        <Providers>
          <ThemeProvider initialTheme={initialTheme}>
            <CosmicCanvasBackground />
            {children}
          </ThemeProvider>
        </Providers>
      </body>
    </html>
  );
}
