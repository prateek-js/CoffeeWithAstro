"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";

interface AdminPublicChart {
  id: string;
  label: string;
  publishedAt: string;
  captionVersion: number;
}

interface PublicChartEvent {
  action: string;
  userId: string;
  kundliId: string;
  captionVersion: number | null;
  createdAt: string;
}

interface ModerationResponse {
  count: number;
  items: AdminPublicChart[];
  events: PublicChartEvent[];
}

export default function AdminResearchLabPage() {
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<AdminPublicChart[]>([]);
  const [events, setEvents] = useState<PublicChartEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/admin/public-charts");
        if (!response.ok) {
          if (!cancelled) setError("Could not load Research Lab moderation.");
          return;
        }
        const data = await response.json() as ModerationResponse;
        if (!cancelled) {
          setCount(data.count);
          setItems(data.items);
          setEvents(data.events);
        }
      } catch {
        if (!cancelled) setError("Could not load Research Lab moderation.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  async function unpublish(item: AdminPublicChart) {
    if (!window.confirm(`${item.label} will be hidden from Research Lab immediately. Unpublish ${item.label}?`)) return;
    setRemovingId(item.id);
    setError("");
    try {
      const response = await fetch(`/api/admin/public-charts/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      if (!response.ok) {
        setError(`${item.label} could not be un-published. Please try again.`);
        return;
      }
      setItems((current) => current.filter((candidate) => candidate.id !== item.id));
      setCount((current) => Math.max(0, current - 1));
    } catch {
      setError(`${item.label} could not be un-published while offline. Please try again.`);
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Research Lab moderation"
        subtitle="Review public chart snapshots and revoke them after a complaint without exposing owner identity in the public list."
      />
      <section className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground">
        <p><strong>Legal review required before launch.</strong> The consent caption, reduced birth-year/city disclosure and audit-log retention must be approved before Research Lab becomes available to Premium astrologers.</p>
        <p className="mt-2">The launch/kill switch is <Link href="/admin/feature-flags" className="font-semibold text-accent underline underline-offset-4">Feature Flags</Link>. Moderation and Unpublish remain available while Research Lab is hidden.</p>
      </section>

      <h2 className="font-serif text-lg font-semibold">{count} public {count === 1 ? "chart" : "charts"}</h2>
      {loading ? <p role="status">Loading public charts…</p> : error && items.length === 0 ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {error && items.length > 0 ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table aria-label="Public chart moderation" className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-surface-muted text-xs text-foreground/70"><tr><th className="px-3 py-2">Public chart</th><th className="px-3 py-2">Consent</th><th className="px-3 py-2">Published</th><th className="px-3 py-2">Action</th></tr></thead>
          <tbody>
            {items.length === 0 && !loading ? <tr><td colSpan={4} className="px-4 py-6 text-center text-foreground/65">No public charts require moderation.</td></tr> : null}
            {items.map((item) => (
              <tr key={item.id} className="border-b border-border/60 last:border-0">
                <th scope="row" className="px-3 py-3 font-medium">{item.label}</th>
                <td className="px-3 py-3">v{item.captionVersion}</td>
                <td className="px-3 py-3">{new Date(item.publishedAt).toLocaleDateString()}</td>
                <td className="px-3 py-3"><Button type="button" variant="dangerGhost" size="sm" onClick={() => void unpublish(item)} isLoading={removingId === item.id}>Unpublish {item.label}</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-lg font-semibold">Recent publication events</h2>
        <p className="text-xs text-foreground/65">Internal identifiers below are visible only through the independently guarded admin route.</p>
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted"><tr><th className="px-3 py-2">Action</th><th className="px-3 py-2">User ID</th><th className="px-3 py-2">Kundli ID</th><th className="px-3 py-2">Time</th></tr></thead>
            <tbody>{events.map((event) => (
              <tr key={`${event.action}-${event.userId}-${event.kundliId}-${event.createdAt}`} className="border-b border-border/60 last:border-0">
                <td className="px-3 py-2">{event.action}</td><td className="px-3 py-2">{event.userId}</td><td className="px-3 py-2">{event.kundliId}</td><td className="px-3 py-2">{new Date(event.createdAt).toLocaleString()}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
