"use client";

import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { useCommandPaletteOpen, useCommands } from "@/components/command/CommandProvider";
import { useFeatureAccess } from "@/components/feature-flags/FeatureFlagsProvider";
import { useProfile } from "@/components/profile/ProfileProvider";
import { useToast } from "@/components/ui/ToastProvider";
import type { Command } from "@/lib/command-palette";
import {
  DASHBOARD_TABS,
  dashboardNavHref,
  resolveActiveTabHref,
  visibleDashboardTabs,
} from "@/lib/dashboard-tabs";
import { profileCanAccessPathname } from "@/lib/user-profile";

interface KundliSummary {
  id: string;
  name: string;
  placeOfBirth: string;
}

/** Charts shown before the user types; the rest appear only while searching. */
const KUNDLIS_SHOWN_WHEN_EMPTY = 5;

/**
 * The commands every dashboard page has: go to a page, open one of your
 * charts, make the current page your landing page. Renders nothing.
 */
export function GlobalCommands() {
  const router = useRouter();
  const pathname = usePathname();
  const { status } = useSession();
  const featureAccess = useFeatureAccess();
  const profile = useProfile();
  const { open } = useCommandPaletteOpen();
  const { showToast } = useToast();
  const [kundlis, setKundlis] = useState<KundliSummary[] | null>(null);
  const requested = useRef(false);

  // TASK-055: the palette offers only pages the user's profile may open —
  // same filter DashboardNav applies, so neither chrome offers a page the
  // server gate would bounce.
  const visibleTabs = visibleDashboardTabs(featureAccess).filter((tab) =>
    profileCanAccessPathname(profile, tab.href),
  );
  const activeHref = resolveActiveTabHref(pathname, visibleTabs);
  const tabsKey = visibleTabs.map((tab) => tab.href).join("|");

  // Charts load the first time the palette opens, not on every page view.
  useEffect(() => {
    if (!open || status !== "authenticated" || requested.current) return;
    requested.current = true;
    (async () => {
      try {
        const response = await fetch("/api/kundli");
        if (!response.ok) throw new Error(`status ${response.status}`);
        const rows = (await response.json()) as KundliSummary[];
        setKundlis(rows.map(({ id, name, placeOfBirth }) => ({ id, name, placeOfBirth })));
      } catch {
        requested.current = false;
      }
    })();
  }, [open, status]);

  const commands = useMemo<Command[]>(() => {
    const shown = tabsKey.split("|");
    const tabs = DASHBOARD_TABS.filter((tab) => shown.includes(tab.href));
    const activeTab = tabs.find((tab) => tab.href === activeHref);

    async function setLandingPage(href: string, name: string) {
      try {
        const response = await fetch("/api/preferences/dashboard-tab", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tab: href }),
        });
        if (!response.ok) throw new Error(`status ${response.status}`);
        showToast({ title: `${name} is now your landing page`, variant: "success", duration: 3000 });
      } catch (error) {
        console.error("Failed to persist default dashboard tab.", error);
        showToast({ title: "Couldn't save your landing page", message: "Please try again.", variant: "danger" });
      }
    }

    const list: Command[] = tabs.map((tab) => ({
      id: `page:${tab.href}`,
      label: tab.name,
      group: "Go to",
      active: tab.href === activeHref,
      run: () => router.push(dashboardNavHref(tab.href)),
    }));

    list.push({
      id: "action:new-chart",
      label: "Create a new chart",
      group: "Actions",
      keywords: ["add", "kundli", "birth"],
      run: () => router.push("/dashboard/kundlis/new"),
    });
    if (status === "authenticated" && activeTab) {
      list.push({
        id: "action:landing-page",
        label: `Make ${activeTab.name} my landing page`,
        group: "Actions",
        keywords: ["default", "home", "start", "sign in"],
        run: () => void setLandingPage(activeTab.href, activeTab.name),
      });
    }

    (kundlis ?? []).forEach((kundli, position) => {
      list.push({
        id: `kundli:${kundli.id}`,
        label: `Open ${kundli.name}’s chart`,
        group: "Your charts",
        hint: kundli.placeOfBirth,
        keywords: [kundli.name, "kundli", "switch", "chart"],
        queryOnly: position >= KUNDLIS_SHOWN_WHEN_EMPTY,
        run: () => router.push(`/dashboard/kundlis/${kundli.id}`),
      });
    });

    return list;
  }, [tabsKey, activeHref, kundlis, status, router, showToast]);

  useCommands("global", commands, 10);
  return null;
}
