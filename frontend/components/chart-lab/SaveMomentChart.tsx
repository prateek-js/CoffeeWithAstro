"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { KundliLimitNotice } from "@/components/kundli/KundliLimitNotice";
import type { MomentInput } from "./MomentTab";

export interface SaveMomentChartProps {
  moment: MomentInput;
  operationKey: string;
  chartCount: number;
  maxFreeKundlis: number | null;
  showUpgrade: boolean;
}

function defaultChartName(moment: MomentInput): string {
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${moment.date}T00:00:00.000Z`));
  return `Moment: ${date}, ${moment.time}, ${moment.placeLabel}`;
}

export function SaveMomentChart({
  moment,
  operationKey,
  chartCount,
  maxFreeKundlis,
  showUpgrade,
}: SaveMomentChartProps) {
  const [name, setName] = useState(() => defaultChartName(moment));
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [limit, setLimit] = useState<number | null | undefined>(undefined);
  const [error, setError] = useState("");
  const actionGuard = useRef(false);

  useEffect(() => {
    setName(defaultChartName(moment));
    setSaving(false);
    setSavedId(null);
    setLimit(undefined);
    setError("");
    actionGuard.current = false;
  }, [moment]);

  async function save() {
    if (actionGuard.current || savedId) return;
    if (!name.trim()) {
      setError("Enter a name for this saved chart.");
      return;
    }
    actionGuard.current = true;
    setSaving(true);
    setError("");
    setLimit(undefined);

    try {
      const response = await fetch("/api/kundli", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          dateOfBirth: moment.date,
          timeOfBirth: moment.time,
          placeOfBirth: moment.placeLabel,
          latitude: moment.latitude,
          longitude: moment.longitude,
          operationKey,
        }),
      });
      const data = await response.json().catch(() => null) as { id?: unknown; error?: unknown; limit?: unknown } | null;
      if (!response.ok) {
        if (response.status === 403 && data?.error === "kundli_limit_reached") {
          setLimit(typeof data.limit === "number" ? data.limit : null);
        } else {
          setError("Could not save this chart. Please try again.");
        }
        actionGuard.current = false;
        setSaving(false);
        return;
      }
      if (typeof data?.id !== "string") {
        setError("Could not save this chart. Please try again.");
        actionGuard.current = false;
        setSaving(false);
        return;
      }
      setSavedId(data.id);
      setSaving(false);
    } catch {
      setError("Could not save this chart. Please try again.");
      actionGuard.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-label="Save moment chart" className="flex max-w-xl flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      {maxFreeKundlis !== null ? (
        <p className="text-xs text-foreground/65">{chartCount} / {maxFreeKundlis} Free Charts Used</p>
      ) : null}
      {savedId ? (
        <Link href={`/dashboard/kundlis/${savedId}`} className="font-semibold text-accent underline underline-offset-4">
          Open saved chart
        </Link>
      ) : (
        <>
          <Input
            id="saved-moment-name"
            label="Saved chart name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="button" onClick={save} isLoading={saving}>Save moment chart</Button>
        </>
      )}
      {limit !== undefined ? <KundliLimitNotice limit={limit} showUpgrade={showUpgrade} /> : null}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </section>
  );
}
