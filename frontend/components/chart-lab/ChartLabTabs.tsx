"use client";

import { useState, type KeyboardEvent } from "react";
import { PracticeTab } from "./PracticeTab";
import { MomentTab } from "./MomentTab";
import type { UserProfile } from "@/lib/user-profile";

export interface ChartLabTabsProps {
  profile: UserProfile;
  initialText?: string;
  initialTab?: "practice" | "moment";
  chartCount: number;
  maxFreeKundlis: number | null;
  showUpgrade: boolean;
}

export function ChartLabTabs({
  profile,
  initialText,
  initialTab = "practice",
  chartCount,
  maxFreeKundlis,
  showUpgrade,
}: ChartLabTabsProps) {
  const [active, setActive] = useState(initialTab);
  const tabs = ["practice", "moment"] as const;

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, tab: "practice" | "moment") {
    const currentIndex = tabs.indexOf(tab);
    const nextIndex = event.key === "ArrowRight" ? (currentIndex + 1) % tabs.length
      : event.key === "ArrowLeft" ? (currentIndex - 1 + tabs.length) % tabs.length
        : event.key === "Home" ? 0
          : event.key === "End" ? tabs.length - 1
            : null;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex];
    setActive(next);
    document.getElementById(`chart-lab-${next}-tab`)?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label="Chart Lab mode" className="flex gap-2 border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`chart-lab-${tab}-tab`}
            aria-selected={active === tab}
            aria-controls={`chart-lab-${tab}-panel`}
            tabIndex={active === tab ? 0 : -1}
            onKeyDown={(event) => handleTabKey(event, tab)}
            onClick={() => setActive(tab)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              active === tab ? "border-primary text-primary" : "border-transparent text-foreground/65 hover:text-foreground"
            }`}
          >
            {tab === "practice" ? "Practice" : "Moment"}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`chart-lab-${active}-panel`}
        aria-labelledby={`chart-lab-${active}-tab`}
      >
        {active === "practice" ? (
          <PracticeTab profile={profile} initialText={initialText} />
        ) : (
          <MomentTab
            profile={profile}
            chartCount={chartCount}
            maxFreeKundlis={maxFreeKundlis}
            showUpgrade={showUpgrade}
          />
        )}
      </div>
    </div>
  );
}
