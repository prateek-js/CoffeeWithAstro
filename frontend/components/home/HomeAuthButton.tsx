"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useEffect, useId, useRef, useState, type JSX } from "react";
import { createPortal } from "react-dom";

import { BrandMark } from "@/components/chrome/BrandMark";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  ShieldCheckIcon,
} from "@/components/chrome/HomeIcons";

function GoogleGlyph(): JSX.Element {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

interface QuickGoogleSignInButtonProps {
  isSignedIn: boolean;
  label?: string;
  signedInLabel?: string;
  className?: string;
  callbackUrl?: string;
}

export function QuickGoogleSignInButton({
  isSignedIn,
  label = "Continue with Google — Free Chart",
  signedInLabel = "Open My Dashboard",
  className = "",
  callbackUrl = "/dashboard",
}: QuickGoogleSignInButtonProps): JSX.Element {
  const [isPending, setIsPending] = useState(false);

  if (isSignedIn) {
    return (
      <Link
        href="/dashboard"
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 ${className}`}
      >
        <span>{signedInLabel}</span>
        <ArrowRightIcon className="h-4 w-4" />
      </Link>
    );
  }

  const handleContinue = () => {
    if (isPending) return;
    setIsPending(true);
    void signIn("google", { callbackUrl }).catch(() => {
      setIsPending(false);
    });
  };

  return (
    <button
      type="button"
      onClick={handleContinue}
      disabled={isPending}
      aria-busy={isPending}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-75 ${className}`}
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
        <GoogleGlyph />
      </span>
      <span>{isPending ? "Opening Google…" : label}</span>
    </button>
  );
}

interface HomeAuthButtonProps {
  isSignedIn: boolean;
  userName?: string | null;
}

export function HomeAuthButton({ isSignedIn, userName }: HomeAuthButtonProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const primaryActionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    primaryActionRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (isSignedIn) {
    return (
      <Link
        href="/dashboard"
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
      >
        <span>{userName ? "Dashboard" : "Open Dashboard"}</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Link>
    );
  }

  const handleClose = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleGoogleSignIn = () => {
    if (isPending) return;
    setIsPending(true);
    void signIn("google", { callbackUrl: "/dashboard" }).catch(() => {
      setIsPending(false);
    });
  };

  const modal =
    open && mounted
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
            onClick={(event) => {
              if (event.target === event.currentTarget) handleClose();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="relative w-full max-w-md rounded-2xl border border-border bg-surface p-6 text-foreground shadow-2xl sm:p-7"
            >
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close sign in dialog"
                className="absolute right-4 top-4 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-foreground/60 transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                <CloseIcon className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-2.5 text-primary">
                <BrandMark className="h-6 w-6" />
                <span className="font-serif text-base font-semibold tracking-tight text-foreground">
                  CoffeeWithAstro
                </span>
              </div>

              <h2
                id={titleId}
                className="mt-4 font-serif text-2xl font-semibold tracking-tight text-foreground"
              >
                Open your personal chart
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground/70">
                Sign in with Google in one tap — no password or separate signup form needed.
              </p>

              <button
                ref={primaryActionRef}
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isPending}
                aria-busy={isPending}
                className="mt-6 flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-border bg-foreground px-4 py-3 text-sm font-semibold text-background shadow-sm transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-70"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                  <GoogleGlyph />
                </span>
                <span>{isPending ? "Connecting to Google…" : "Continue with Google"}</span>
              </button>

              <ul className="mt-5 space-y-2 border-t border-border/70 pt-4 text-xs text-foreground/70">
                <li className="flex items-center gap-2">
                  <CheckIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>Full Lahiri Vedic birth chart (D1 &amp; D9) + Nakshatra profile</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>Vimshottari Dasha timelines and daily transit forecast</span>
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>Your birth data stays private and is never shared</span>
                </li>
              </ul>

              <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-3.5 text-xs text-foreground/55">
                <span>Need the full sign-in page?</span>
                <Link
                  href="/signin"
                  onClick={() => setOpen(false)}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  Open /signin
                </Link>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
      >
        Sign In
      </button>
      {modal}
    </>
  );
}
