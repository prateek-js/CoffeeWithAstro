"use client";

import { useEffect, useMemo, useRef, useState, type JSX } from "react";

import {
  MapPinIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
} from "@/components/chrome/HomeIcons";
import { useLiveSkyDate } from "@/hooks/useLiveSkyDate";
import {
  AAKASH_CITIES,
  DEFAULT_AAKASH_CITY,
  buildAakashSky,
  type AakashCity,
} from "@/lib/aakash-sky";
import { AakashHorizonView } from "./AakashHorizonView";
import { NakshatraPatti } from "./NakshatraPatti";

/** Continuous scrubber spans -72 hours to +72 hours in 15-minute increments. */
const SCRUB_MIN_MINUTES = -72 * 60;
const SCRUB_MAX_MINUTES = 72 * 60;
const SCRUB_STEP_MINUTES = 15;
const PLAY_TICK_MS = 90;
const PLAY_STEP_MINUTES = 15;

const INDIA_CITIES = AAKASH_CITIES.filter((c) => c.country === "India");
const GLOBAL_CITIES = AAKASH_CITIES.filter((c) => c.country !== "India");

function formatLatLng(lat: number, lng: number): string {
  const latDir = lat >= 0 ? "N" : "S";
  const lngDir = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lng).toFixed(2)}° ${lngDir}`;
}

function formatOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return "Live now";
  const sign = offsetMinutes > 0 ? "+" : "−";
  const abs = Math.abs(offsetMinutes);
  const days = Math.floor(abs / (24 * 60));
  const hours = Math.floor((abs % (24 * 60)) / 60);
  const mins = abs % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 && days === 0) parts.push(`${mins}m`);
  return `${sign}${parts.join(" ")}`;
}

function LiveSkySkeleton(): JSX.Element {
  return (
    <div
      data-testid="live-sky-skeleton"
      aria-busy="true"
      aria-label="Calculating live sky positions"
      className="space-y-4"
    >
      <div className="h-14 animate-pulse rounded-2xl border border-border/60 bg-surface/50" />
      <div className="aspect-[960/430] w-full animate-pulse rounded-2xl border border-border/60 bg-surface/50" />
      <div className="grid gap-3 sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-20 animate-pulse rounded-xl border border-border/60 bg-surface/50"
          />
        ))}
      </div>
    </div>
  );
}

export function LiveSky(): JSX.Element {
  const { date, isLive, scrubTo, backToToday } = useLiveSkyDate();
  const [cityId, setCityId] = useState<string>(DEFAULT_AAKASH_CITY.id);
  const [selectedPlanet, setSelectedPlanet] = useState<string>("Moon");
  const [offsetMinutes, setOffsetMinutes] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Base timestamp captured when scrubbing/playing begins so slider steps stay stable
  const anchorTimeRef = useRef<number | null>(null);

  const selectedCity: AakashCity = useMemo(
    () => AAKASH_CITIES.find((c) => c.id === cityId) ?? DEFAULT_AAKASH_CITY,
    [cityId],
  );

  // Keep anchor synced to live clock when live
  useEffect(() => {
    if (isLive && date !== null) {
      anchorTimeRef.current = date.getTime();
      setOffsetMinutes(0);
    }
  }, [isLive, date]);

  // Smooth Play/Pause sky animation
  useEffect(() => {
    if (!isPlaying) return;
    if (anchorTimeRef.current === null && date !== null) {
      anchorTimeRef.current = date.getTime();
    }

    const id = window.setInterval(() => {
      setOffsetMinutes((prev) => {
        const next =
          prev + PLAY_STEP_MINUTES > SCRUB_MAX_MINUTES
            ? SCRUB_MIN_MINUTES
            : prev + PLAY_STEP_MINUTES;
        const base = anchorTimeRef.current ?? Date.now();
        scrubTo(new Date(base + next * 60_000));
        return next;
      });
    }, PLAY_TICK_MS);

    return () => window.clearInterval(id);
  }, [isPlaying, date, scrubTo]);

  const handleOffsetChange = (nextMinutes: number) => {
    const clamped = Math.max(SCRUB_MIN_MINUTES, Math.min(SCRUB_MAX_MINUTES, nextMinutes));
    if (anchorTimeRef.current === null) {
      anchorTimeRef.current = (date ?? new Date()).getTime();
    }
    setOffsetMinutes(clamped);
    if (clamped === 0 && !isPlaying) {
      backToToday();
    } else {
      scrubTo(new Date(anchorTimeRef.current + clamped * 60_000));
    }
  };

  const handleResetNow = () => {
    setIsPlaying(false);
    setOffsetMinutes(0);
    anchorTimeRef.current = null;
    backToToday();
  };

  const togglePlay = () => {
    if (!isPlaying && anchorTimeRef.current === null) {
      anchorTimeRef.current = (date ?? new Date()).getTime();
    }
    setIsPlaying((prev) => !prev);
  };

  const sky = useMemo(
    () => (date === null ? null : buildAakashSky(date, selectedCity)),
    [date, selectedCity],
  );

  const focusedBody = useMemo(() => {
    if (!sky) return null;
    return sky.bodies.find((b) => b.name === selectedPlanet) ?? sky.bodies[0] ?? null;
  }, [sky, selectedPlanet]);

  return (
    <div className="space-y-7">
      {/* Editorial Section Header */}
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          Aakash · The Sky Over You
        </p>
        <h2 className="mt-1.5 text-balance font-serif text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Look up. This is your sky right now.
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-foreground/72">
          Imagine stepping outside and looking up. The horizontal line is your horizon — East on the
          left, West on the right. The golden arch traces the path of the planets across the 27
          nakshatras. What sits above the line is in your sky right now.
        </p>
      </div>

      {sky === null ? (
        <LiveSkySkeleton />
      ) : (
        <div className="space-y-6">
          {/* City Picker + Local Time Strip */}
          <div className="flex flex-col gap-3 rounded-2xl border border-border/75 bg-surface/75 px-4 py-3.5 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="aakash-city-select"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground/80"
              >
                <MapPinIcon className="h-4 w-4 text-primary" />
                <span>Sky over</span>
              </label>

              <select
                id="aakash-city-select"
                aria-label="Choose city"
                value={selectedCity.id}
                onChange={(e) => setCityId(e.target.value)}
                className="min-h-10 cursor-pointer rounded-xl border border-border bg-background px-3 py-1.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/60 focus:border-primary focus:outline-none"
              >
                <optgroup label="India">
                  {INDIA_CITIES.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}, {city.region}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="World">
                  {GLOBAL_CITIES.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}, {city.country}
                    </option>
                  ))}
                </optgroup>
              </select>

              <span className="hidden text-xs tabular-nums text-foreground/55 md:inline">
                {formatLatLng(selectedCity.lat, selectedCity.lng)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:justify-end">
              <span
                data-testid="live-sky-as-of"
                className="font-mono font-semibold tabular-nums text-foreground"
              >
                {sky.localTimeText}
              </span>
              <span aria-hidden="true" className="text-foreground/35">
                ·
              </span>
              <span className="text-foreground/70">{sky.localDateText}</span>
              {!isLive && (
                <>
                  <span aria-hidden="true" className="text-foreground/35">
                    ·
                  </span>
                  <span className="font-medium text-primary">
                    {isPlaying ? "Playing" : formatOffsetLabel(offsetMinutes)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Horizon Sky Dome Visualization */}
          <AakashHorizonView
            sky={sky}
            selectedPlanet={selectedPlanet}
            onSelectPlanet={setSelectedPlanet}
          />

          {/* Interactive Time Controls: Play/Pause + Continuous Slider + Quick Jumps + Now */}
          <div className="flex flex-col gap-3 rounded-2xl border border-border/75 bg-surface/75 px-4 py-3.5 backdrop-blur-sm sm:flex-row sm:items-center sm:gap-4 sm:px-5">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause sky animation" : "Play sky animation"}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                {isPlaying ? (
                  <>
                    <PauseIcon className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <PlayIcon className="h-3.5 w-3.5" />
                    <span>Play sky</span>
                  </>
                )}
              </button>

              {(!isLive || isPlaying) && (
                <button
                  type="button"
                  onClick={handleResetNow}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground/85 transition-colors hover:bg-surface-muted"
                >
                  <RotateCcwIcon className="h-3.5 w-3.5 text-primary" />
                  <span>Now</span>
                </button>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-foreground/60 tabular-nums">
                <span>−3 days</span>
                <span className="text-foreground/80">
                  {isLive ? "Live right now" : `Shifted ${formatOffsetLabel(offsetMinutes)}`}
                </span>
                <span>+3 days</span>
              </div>
              <input
                type="range"
                aria-label="Sky time"
                min={SCRUB_MIN_MINUTES}
                max={SCRUB_MAX_MINUTES}
                step={SCRUB_STEP_MINUTES}
                value={offsetMinutes}
                onChange={(e) => {
                  setIsPlaying(false);
                  handleOffsetChange(Number(e.target.value));
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  handleOffsetChange(offsetMinutes - 6 * 60);
                }}
                className="min-h-9 cursor-pointer whitespace-nowrap rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-xs font-medium tabular-nums text-foreground/75 transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                −6h
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  handleOffsetChange(offsetMinutes + 6 * 60);
                }}
                className="min-h-9 cursor-pointer whitespace-nowrap rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-xs font-medium tabular-nums text-foreground/75 transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                +6h
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  handleOffsetChange(offsetMinutes + 24 * 60);
                }}
                className="min-h-9 cursor-pointer whitespace-nowrap rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-xs font-medium tabular-nums text-foreground/75 transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                +24h
              </button>
            </div>
          </div>

          {/* 3-Column "How to Read This Sky" Legend */}
          <div className="grid gap-6 border-y border-border/70 py-5 md:grid-cols-3">
            <div>
              <p className="text-xs font-semibold text-foreground">
                1. Each circle is a Vedic graha
              </p>
              <div
                role="group"
                aria-label="Select a planet to inspect"
                className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1.5"
              >
                {sky.bodies.map((body) => {
                  const active = body.name === selectedPlanet;
                  return (
                    <button
                      key={body.name}
                      type="button"
                      onClick={() => setSelectedPlanet(body.name)}
                      aria-pressed={active}
                      className={`inline-flex cursor-pointer items-center gap-1 text-xs transition-colors ${
                        active
                          ? "font-semibold text-primary underline underline-offset-4"
                          : "text-foreground/70 hover:text-foreground"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: body.color }}
                      />
                      <span>{body.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-foreground">
                2. Above the line, it is up in your sky
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-foreground/70">
                Planets above the golden horizon line are currently overhead or rising over{" "}
                {sky.city.name}. Planets below the line have set beneath the horizon for now.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-foreground">
                3. Move through time
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-foreground/70">
                Press <span className="font-medium text-foreground">Play sky</span> or drag the
                slider to watch the Sun, Moon, and planets rise in the East and set in the West.
              </p>
            </div>
          </div>

          {/* 5-Fact Panchang Snapshot Strip */}
          <div
            data-testid="aakash-panchang-grid"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="rounded-xl border border-border/70 bg-surface/70 p-3.5 backdrop-blur-sm">
              <p className="text-[11px] font-medium text-foreground/55">Vaar · Vedic Day</p>
              <p className="mt-1 font-serif text-lg font-semibold text-foreground">
                {sky.vaar.sanskrit}
              </p>
              <p className="mt-0.5 text-xs text-foreground/65">
                {sky.vaar.english} · Ruled by {sky.vaar.lord}
              </p>
            </div>

            <div className="rounded-xl border border-border/70 bg-surface/70 p-3.5 backdrop-blur-sm">
              <p className="text-[11px] font-medium text-foreground/55">Tithi · Lunar Day</p>
              <p className="mt-1 font-serif text-lg font-semibold text-foreground">
                {sky.moon.paksha} {sky.moon.tithiName}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-foreground/65">
                {sky.moon.phaseName} · {sky.moon.illuminationPct}% lit
              </p>
            </div>

            <div
              data-testid="live-sky-moon-card"
              className="rounded-xl border border-border/70 bg-surface/70 p-3.5 backdrop-blur-sm"
            >
              <p className="text-[11px] font-medium text-foreground/55">Chandra Nakshatra</p>
              <p className="mt-1 font-serif text-lg font-semibold text-foreground">
                {sky.moon.nakshatraName}
              </p>
              <p className="mt-0.5 text-xs text-foreground/65">
                Pada {sky.moon.pada} · Moon in {sky.moon.signName}
              </p>
            </div>

            <div className="rounded-xl border border-border/70 bg-surface/70 p-3.5 backdrop-blur-sm">
              <p className="text-[11px] font-medium text-foreground/55">Lagna Rising (East)</p>
              <p className="mt-1 font-serif text-lg font-semibold text-foreground">
                {sky.lagna.signSymbol} {sky.lagna.signName}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-foreground/65">
                {Math.floor(sky.lagna.degreeInSign)}° · {sky.lagna.nakshatraName}
              </p>
            </div>

            <div
              data-testid="aakash-above-horizon-summary"
              className="rounded-xl border border-border/70 bg-surface/70 p-3.5 backdrop-blur-sm sm:col-span-2 lg:col-span-1"
            >
              <p className="text-[11px] font-medium text-foreground/55">
                Up in {sky.city.name} now
              </p>
              <p className="mt-1 font-serif text-base font-semibold leading-snug text-foreground">
                {sky.aboveHorizonBodies.length > 0
                  ? sky.aboveHorizonBodies.map((b) => b.name).join(", ")
                  : "All 7 planets below horizon"}
              </p>
              <p className="mt-0.5 text-xs text-foreground/65">
                {sky.aboveHorizonBodies.length} of 7 physical bodies above horizon
              </p>
            </div>
          </div>

          {/* Nakshatra Patti Flat 360° Ribbon */}
          <NakshatraPatti
            sky={sky}
            selectedPlanet={selectedPlanet}
            onSelectPlanet={setSelectedPlanet}
          />

          {/* Focused Planet Spotlight + Compact 9-Graha Ephemeris Table */}
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {focusedBody && (
              <div
                data-testid="aakash-planet-spotlight"
                className="rounded-2xl border border-border/75 bg-surface/75 p-5 backdrop-blur-sm lg:col-span-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-primary">Focused Graha</p>
                    <h3 className="mt-1 flex items-center gap-2 font-serif text-2xl font-semibold text-foreground">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-[#0B0E1A]"
                        style={{ backgroundColor: focusedBody.color }}
                      >
                        {focusedBody.glyph}
                      </span>
                      <span>
                        {focusedBody.name} in {focusedBody.signName}
                      </span>
                    </h3>
                  </div>

                  <span className="text-xs font-semibold tabular-nums text-foreground/75">
                    {focusedBody.aboveHorizon ? "Above horizon" : "Below horizon"}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-foreground/75">
                  {focusedBody.meaning}
                </p>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border/60 pt-4 text-xs">
                  <div>
                    <dt className="text-foreground/55">Sidereal Position</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-foreground">
                      {focusedBody.signSymbol} {focusedBody.signName}{" "}
                      {focusedBody.degreeInSign.toFixed(1)}°
                    </dd>
                  </div>
                  <div>
                    <dt className="text-foreground/55">Nakshatra</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {focusedBody.nakshatraName} · Pada {focusedBody.pada}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-foreground/55">Sky over {sky.city.name}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-foreground">
                      {focusedBody.altitudeDeg >= 0 ? "+" : ""}
                      {Math.round(focusedBody.altitudeDeg)}° alt · {focusedBody.compass}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-foreground/55">Motion</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {focusedBody.isNode
                        ? "Mean lunar node (retrograde)"
                        : focusedBody.retrograde
                          ? "Retrograde (Vakri)"
                          : "Direct (Margi)"}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 border-t border-border/60 pt-3 text-xs text-foreground/55">
                  {focusedBody.cadence}
                </p>
              </div>
            )}

            {/* Full 9-Graha Ephemeris List */}
            <div className="rounded-2xl border border-border/75 bg-surface/75 p-4 backdrop-blur-sm sm:p-5 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  All 9 Vedic Grahas over {sky.city.name}
                </h3>
                <span className="text-xs text-foreground/60">
                  Sidereal Lahiri · Tap any row to focus
                </span>
              </div>

              <div className="divide-y divide-border/55">
                {sky.bodies.map((body) => {
                  const active = body.name === selectedPlanet;
                  return (
                    <button
                      key={body.name}
                      type="button"
                      data-testid="graha-row"
                      data-graha={body.name}
                      onClick={() => setSelectedPlanet(body.name)}
                      className={`grid w-full cursor-pointer grid-cols-12 items-center gap-2 rounded-lg px-2 py-2.5 text-left text-xs transition-colors ${
                        active
                          ? "bg-primary/12 text-foreground"
                          : "hover:bg-surface-muted/60 text-foreground/85"
                      }`}
                    >
                      <span className="col-span-4 flex items-center gap-2 font-semibold sm:col-span-3">
                        <span
                          aria-hidden="true"
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: body.color }}
                        />
                        <span className="truncate">{body.name}</span>
                        {body.retrograde && (
                          <span
                            data-testid="retrograde-badge"
                            title="Retrograde"
                            className="font-mono text-[10px] text-primary"
                          >
                            ℞
                          </span>
                        )}
                      </span>

                      <span className="col-span-4 truncate text-foreground/80 sm:col-span-3">
                        {body.signSymbol} {body.signName}{" "}
                        <span className="font-mono tabular-nums text-foreground/55">
                          {Math.floor(body.degreeInSign)}°
                        </span>
                      </span>

                      <span className="hidden truncate text-foreground/65 sm:col-span-3 sm:inline">
                        {body.nakshatraName} · P{body.pada}
                      </span>

                      <span
                        className={`col-span-4 text-right font-mono tabular-nums sm:col-span-3 ${
                          body.aboveHorizon ? "font-semibold text-primary" : "text-foreground/50"
                        }`}
                      >
                        {body.aboveHorizon
                          ? `Up · +${Math.round(body.altitudeDeg)}° ${body.compass}`
                          : `Set · ${Math.round(body.altitudeDeg)}°`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quiet Methodology Caption */}
          <p className="text-xs leading-relaxed text-foreground/55">
            Sidereal zodiac, Lahiri (Chitra Paksha) ayanamsa. Physical planets are plotted at their
            true geometric altitude and compass direction for {sky.city.name}; Rahu and Ketu are
            mean lunar nodes placed along the ecliptic path.
          </p>
        </div>
      )}
    </div>
  );
}
