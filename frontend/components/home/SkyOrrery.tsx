"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type JSX } from "react";

import type { OrreryOrb } from "@/lib/live-sky";
import { SkyOrreryFallback } from "./SkyOrreryFallback";

const SkyOrreryScene = dynamic(() => import("./SkyOrreryScene"), {
  ssr: false,
});

function hasWebGL(): boolean {
  if (typeof window === "undefined" || typeof window.WebGLRenderingContext === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function SkyOrrery(props: {
  orbs: OrreryOrb[];
  selectedOrbName?: string | null;
  onSelectOrb?: (name: string) => void;
}): JSX.Element {
  const { orbs, selectedOrbName = null, onSelectOrb } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [sceneActive, setSceneActive] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const handleContextLost = useCallback(() => {
    setContextLost(true);
  }, []);

  useEffect(() => {
    if (contextLost) return;
    if (prefersReducedMotion() || !hasWebGL()) return;
    const node = containerRef.current;
    if (!node || typeof window.IntersectionObserver === "undefined") return;

    const observer = new window.IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setSceneActive(true);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [contextLost]);

  const showScene = sceneActive && !contextLost;

  return (
    <div
      ref={containerRef}
      data-testid="sky-orrery"
      className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border/70 bg-background/60"
    >
      {showScene ? (
        <SkyOrreryScene
          orbs={orbs}
          onContextLost={handleContextLost}
          selectedOrbName={selectedOrbName}
          onSelectOrb={onSelectOrb}
        />
      ) : (
        <SkyOrreryFallback
          orbs={orbs}
          selectedOrbName={selectedOrbName}
          onSelectOrb={onSelectOrb}
        />
      )}
    </div>
  );
}
