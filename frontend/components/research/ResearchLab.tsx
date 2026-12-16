"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ZODIAC_SIGNS } from "@/lib/moon-transit-engine";
import { ResearchFilters } from "./ResearchFilters";
import { PublicChartView, type PublicChartDetail } from "./PublicChartView";

type PublicChartListItem = Omit<PublicChartDetail, "planets">;

export function ResearchLab() {
  const [filters, setFilters] = useState("");
  const [items, setItems] = useState<PublicChartListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<PublicChartDetail | null>(null);
  const sequence = useRef(0);

  async function loadItems(query: string, append: boolean) {
    const requestNumber = sequence.current + 1;
    sequence.current = requestNumber;
    setLoading(true);
    setError("");
    try {
      const suffix = query ? `?${query}` : "";
      const response = await fetch(`/api/research/charts${suffix}`);
      if (requestNumber !== sequence.current) return;
      if (response.status === 429) {
        setError("You have reached today's daily research viewing limit. Please try again tomorrow.");
        return;
      }
      if (!response.ok) {
        setError("Could not load public charts. Please try again.");
        return;
      }
      const data = await response.json() as { items: PublicChartListItem[]; nextCursor: string | null };
      if (requestNumber !== sequence.current) return;
      setItems((current) => append ? [...current, ...data.items] : data.items);
      setNextCursor(data.nextCursor);
    } catch {
      if (requestNumber === sequence.current) setError("Could not load public charts. Please try again.");
    } finally {
      if (requestNumber === sequence.current) setLoading(false);
    }
  }

  useEffect(() => {
    setSelected(null);
    void loadItems(filters, false);
  }, [filters]);

  async function openChart(id: string) {
    setError("");
    try {
      const response = await fetch(`/api/research/charts/${encodeURIComponent(id)}`);
      if (response.status === 404) {
        setError("This chart is no longer public.");
        return;
      }
      if (response.status === 429) {
        setError("You have reached today's daily research viewing limit. Please try again tomorrow.");
        return;
      }
      if (!response.ok) {
        setError("Could not open this public chart. Please try again.");
        return;
      }
      setSelected(await response.json() as PublicChartDetail);
    } catch {
      setError("Could not open this public chart. Please try again.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ResearchFilters onApply={setFilters} />
      {error ? <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{error}</p> : null}
      {selected ? (
        <div className="flex flex-col gap-4">
          <Button type="button" variant="outline" className="self-start" onClick={() => setSelected(null)}>Back to results</Button>
          <PublicChartView chart={selected} />
        </div>
      ) : (
        <>
          {loading ? <p role="status">Loading public charts…</p> : null}
          {!loading && items.length === 0 ? <p className="rounded-xl border border-border bg-surface p-6 text-center text-foreground/70">No public charts match these filters.</p> : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((chart) => (
              <article key={chart.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-lg font-semibold">{chart.label}</h2>
                  {chart.mine ? <Badge variant="primary">Yours</Badge> : null}
                </div>
                <p className="text-sm text-foreground/70">Birth year {chart.birthYear} · {chart.placeCity}</p>
                <p className="text-sm text-foreground/70">
                  Ascendant {ZODIAC_SIGNS[chart.ascSignIndex]} · Moon {ZODIAC_SIGNS[chart.moonSignIndex]} · Birth Mahadasha {chart.birthMahadashaLord}
                </p>
                <Button type="button" variant="outline" size="sm" className="mt-auto self-start" onClick={() => void openChart(chart.id)}>
                  Open chart
                </Button>
              </article>
            ))}
          </div>
          {nextCursor ? (
            <Button type="button" variant="outline" className="self-start" onClick={() => {
              const params = new URLSearchParams(filters);
              params.set("cursor", nextCursor);
              void loadItems(params.toString(), true);
            }}>Load more</Button>
          ) : null}
        </>
      )}
    </div>
  );
}
