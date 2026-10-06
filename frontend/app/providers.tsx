"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";

import { FeatureFlagsProvider } from "@/components/feature-flags/FeatureFlagsProvider";
import { ToastProvider } from "@/components/ui/ToastProvider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <FeatureFlagsProvider>
        <ToastProvider>{children}</ToastProvider>
      </FeatureFlagsProvider>
    </SessionProvider>
  );
}
