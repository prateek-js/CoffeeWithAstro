import Link from "next/link";
import { headers } from "next/headers";
import { signIn } from "@/auth";
import { resolveSignInCallback } from "@/lib/signin-callback";
import { CoffeeCupArt } from "@/components/ui/CoffeeCupArt";
import { GlassCard } from "@/components/ui/GlassCard";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";

/**
 * TASK-053 Phase 2: the OAuth consent flow sends the user here with a
 * `callbackUrl` (the /oauth/authorize query preserved) so consent resumes
 * after the Google redirect. Auth.js validates redirect targets against
 * the configured origin (authConfig.trustHost), so an attacker-supplied
 * callbackUrl to a foreign host is rejected by Auth.js itself; only same-
 * app paths survive.
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawCallback = Array.isArray(params.callbackUrl) ? params.callbackUrl[0] : params.callbackUrl;
  // The shared dashboard layout predates per-page callback links and redirects
  // without a query. A same-origin Referer then recovers the requested URL;
  // Auth.js re-validates the relative target again before Google sign-in.
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  const callbackUrl = resolveSignInCallback(
    rawCallback,
    requestHeaders.get("referer"),
    `${protocol}://${host}`,
  );

  return (
    <div className="relative z-10 flex min-h-screen flex-col justify-between p-4 sm:p-8">
      {/* Top Header Navigation */}
      <header className="flex items-center justify-between w-full max-w-6xl mx-auto py-2">
        <Link
          href="/"
          className="group flex items-center gap-3 text-foreground hover:text-primary transition-colors"
          data-testid="signin-home-link"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary/30 to-accent/20 border border-primary/40 shadow-md group-hover:scale-105 transition-transform">
            <span className="text-lg">☕</span>
          </div>
          <div className="flex flex-col">
            <span className="font-serif font-bold text-base tracking-wide text-foreground">
              CoffeeWithAstro
            </span>
            <span className="text-[11px] text-foreground/60 -mt-0.5">
              ← Return to Home
            </span>
          </div>
        </Link>
        <ThemeToggle />
      </header>

      {/* Main Showcase & Auth Container */}
      <main className="my-auto py-8 w-full max-w-6xl mx-auto grid lg:grid-cols-[1.1fr_0.9fr] gap-8 lg:gap-12 items-center">
        {/* Left Side: Brand Story & Feature Showcase */}
        <div className="flex flex-col gap-6 text-left">
          <div className="inline-flex items-center gap-2 self-start rounded-full bg-primary/10 border border-primary/30 px-3.5 py-1 text-xs font-semibold text-primary backdrop-blur-md">
            <span>✨</span>
            <span>Vedic Ephemeris & Morning Mindfulness</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-foreground leading-[1.15]">
            Where Cosmic Alignments Meet Your Morning Brew.
          </h1>

          <p className="text-base sm:text-lg text-foreground/75 leading-relaxed max-w-xl">
            Decode the hidden rhythms of the universe over a warm cup of coffee.
            Calculate high-precision Vedic Kundlis, track daily planetary transits, and consult
            ancient wisdom tailored to your everyday life.
          </p>

          {/* 3 Interactive Feature Highlights */}
          <div className="grid gap-3 sm:grid-cols-3 max-w-xl mt-1">
            <div className="flex flex-col gap-1.5 p-3.5 rounded-xl bg-surface/50 border border-border/50 backdrop-blur-md transition-all hover:border-primary/40">
              <span className="text-xl">☕</span>
              <span className="font-medium text-xs text-foreground">Daily Transit Brew</span>
              <span className="text-[11px] text-foreground/60 leading-snug">
                Minute-by-minute auspicious hours for coffee & decisions.
              </span>
            </div>
            <div className="flex flex-col gap-1.5 p-3.5 rounded-xl bg-surface/50 border border-border/50 backdrop-blur-md transition-all hover:border-primary/40">
              <span className="text-xl">🌌</span>
              <span className="font-medium text-xs text-foreground">3D Celestial View</span>
              <span className="text-[11px] text-foreground/60 leading-snug">
                Interactive spatial birth chart with Vedic house rays.
              </span>
            </div>
            <div className="flex flex-col gap-1.5 p-3.5 rounded-xl bg-surface/50 border border-border/50 backdrop-blur-md transition-all hover:border-primary/40">
              <span className="text-xl">🔮</span>
              <span className="font-medium text-xs text-foreground">AI Astrologer</span>
              <span className="text-[11px] text-foreground/60 leading-snug">
                Coffee-cup symbol readings & classical Parashara insight.
              </span>
            </div>
          </div>

          {/* Sanskrit verse */}
          <div className="hidden sm:flex items-center gap-3 pt-2 text-xs text-foreground/50 border-t border-border/40 max-w-md">
            <span className="font-serif italic text-primary/80">"यथा पिण्डे तथा ब्रह्माण्डे"</span>
            <span>·</span>
            <span>As is the human body, so is the cosmic body.</span>
          </div>
        </div>

        {/* Right Side: Auth Card */}
        <div className="w-full max-w-md mx-auto">
          <GlassCard glow className="relative overflow-hidden p-8 sm:p-10 border-primary/30 shadow-[0_0_50px_rgba(245,158,11,0.12)]">
            {/* Decorative planetary background halo */}
            <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-accent/20 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-16 -left-16 w-40 h-40 rounded-full bg-primary/20 blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col items-center text-center gap-6">
              {/* Steaming Coffee Cup Art */}
              <CoffeeCupArt size="sm" className="mb-[-10px]" />

              <div className="flex flex-col gap-2">
                <span className="text-[10px] uppercase tracking-widest text-primary font-bold">
                  ✦ The Cosmic Sanctuary ✦
                </span>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  Step into the Café
                </h2>
                <p className="text-xs sm:text-sm text-foreground/70 leading-relaxed max-w-xs mx-auto">
                  Sign in securely with Google to open your personal astrological sanctuary.
                </p>
              </div>

              {/* Google Sign-In Form — TASK-011's honoring point is the
                  /dashboard page itself (it redirects to the signed-in
                  user's stored defaultDashboardTab server-side), so the
                  sign-in action keeps the plain /dashboard redirectTo and
                  the preference survives sign-out/sign-in cycles. */}
              <form
                action={async () => {
                  "use server";
                  await signIn("google", { redirectTo: callbackUrl });
                }}
                className="w-full"
              >
                <button
                  type="submit"
                  data-testid="signin-google-button"
                  className="group relative flex w-full items-center justify-center gap-3 rounded-xl bg-surface px-6 py-4 font-semibold text-foreground shadow-lg border border-border transition-all duration-300 hover:-translate-y-1 hover:border-primary/60 hover:shadow-[0_0_25px_rgba(245,158,11,0.25)] active:translate-y-0"
                >
                  {/* Google SVG */}
                  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                  <span className="tracking-wide">Continue with Google</span>
                  <span className="text-primary group-hover:translate-x-1 transition-transform">→</span>
                </button>
              </form>

              {/* Trust & Guarantee Badges */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2 text-[11px] text-foreground/60 border-t border-border/40 w-full">
                <span className="inline-flex items-center gap-1">
                  <span className="text-success text-xs">✓</span> Swiss Ephemeris Precision
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="text-success text-xs">✓</span> 100% Free Natal Kundli
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="text-success text-xs">✓</span> Zero Spam
                </span>
              </div>

              {/* Sample charts explore link */}
              <Link
                href="/"
                className="text-xs text-primary/80 hover:text-primary transition-colors hover:underline"
              >
                Want to explore first? View sample charts on the homepage →
              </Link>
            </div>
          </GlassCard>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-6xl mx-auto py-3 text-center text-xs text-foreground/40 border-t border-border/20">
        CoffeeWithAstro · Vedic Astrology & Morning Mindfulness · All planetary positions calculated in real-time
      </footer>
    </div>
  );
}
