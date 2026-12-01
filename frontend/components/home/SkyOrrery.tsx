"use client";

import { useCallback, useEffect, useRef, useState, type JSX } from "react";
import dynamic from "next/dynamic";

import type { OrreryOrb } from "@/lib/live-sky";
import { SkyOrreryFallback } from "./SkyOrreryFallback";

// The R3F scene is heavy and touches WebGL, so it is code-split and only
// requested once the orrery container has actually scrolled into view.
const SkyOrreryScene = dynamic(() => import("./SkyOrreryScene"), {
  ssr: false,
  loading: () => <SkyOrreryFallback orbs={FALLBACK_PLACEHOLDER_ORBS} />,
});

/**
 * `next/dynamic`'s `loading` is created once at module scope and takes no
 * props, so the pre-load stand-in cannot receive the real orbs. It shows a
 * labelled skeleton, not fake positions — showing invented orbs, even
 * briefly, would put the picture and the data at odds. Real fallbacks
 * (reduced motion / no WebGL / offscreen) always get the true orbs.
 */
const FALLBACK_PLACEHOLDER_ORBS: OrreryOrb[] = [];

export type SkyOrreryMode = "scene" | "fallback";

/** True when the browser cannot create a WebGL context. */
function webglAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return (
      Boolean(window.WebGLRenderingContext) &&
      canvas.getContext("webgl2") !== null
    );
  } catch {
    return false;
  }
}

/** True when the visitor asked the OS for reduced motion. */
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function SkyOrrery(props: { orbs: OrreryOrb[] }): JSX.Element {
  const { orbs } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<SkyOrreryMode>("fallback");
  const [intersected, setIntersected] = useState(false);

  // Decide once per mount: reduced motion or a missing WebGL context pin
  // the fallback for the component's lifetime; the scene never loads.
  useEffect(() => {
    if (prefersReducedMotion() || !webglAvailable()) {
      setMode("fallback");
      return;
    }
    setMode("scene");
  }, []);

  // A WebGL context lost mid-session (GPU reset, tab restore, driver
  // crash) degrades the same way: the scene unmounts and the SVG wheel
  // takes over. There is no path back to the scene — a context the browser
  // has given up on cannot be trusted to stay alive, and silently retrying
  // would risk a flicker loop; the visitor can reload for a fresh canvas.
  const handleContextLost = useCallback(() => {
    setMode("fallback");
  }, []);

  // The scene module is requested only after the container first
  // intersects the viewport; until then the (real-orb) fallback stands in.
  useEffect(() => {
    if (mode !== "scene" || intersected) return;

    const target = containerRef.current;
    if (!target) return;

    if (typeof IntersectionObserver === "undefined") {
      // No observer support: assume the section is visible rather than
      // never loading the real view.
      setIntersected(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIntersected(true);
          observer.disconnect();
        }
      },
      { rootMargin: "80px" },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [mode, intersected]);

  const sceneActive = mode === "scene" && intersected;

  return (
    <div
      ref={containerRef}
      data-testid="sky-orrery"
      data-mode={sceneActive ? "scene" : "fallback"}
      className="relative mx-auto aspect-square w-full max-w-xl overflow-hidden rounded-2xl border border-border/70 bg-surface/40"
    >
      {sceneActive ? (
        <SkyOrreryScene orbs={orbs} onContextLost={handleContextLost} />
      ) : (
        <div className="absolute inset-0 p-4">
          <SkyOrreryFallback orbs={orbs} />
        </div>
      )}
    </div>
  );
}
