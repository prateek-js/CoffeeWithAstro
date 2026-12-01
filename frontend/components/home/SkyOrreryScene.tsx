"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Billboard, OrbitControls, Stars, Text } from "@react-three/drei";
import * as THREE from "three";

import { orbPosition, type OrreryOrb } from "@/lib/live-sky";
import { attachContextLossHandler } from "@/lib/webgl-context-loss";
import { THEMES } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme-provider";

/**
 * Geocentric orrery scene (R3F). Same wheel as the SVG fallback: Earth at
 * the centre, an outer 12-rashi ring with 27 nakshatra ticks, one orbit
 * circle per Chaldean orbit index, and each graha as an orb at its real
 * sidereal longitude (0 deg Aries at -z, clockwise from above — the
 * `orbPosition` convention, verified in Task 2).
 *
 * Motion contract (spec): orbs move ONLY when the data changes — the live
 * refresh or the scrubber — eased toward the new position; there is no
 * decorative spin. Only the background stars drift.
 *
 * Colors come from `design-tokens.ts`'s THEMES via useTheme: WebGL
 * materials need literal color strings (CSS custom properties do not
 * resolve inside three.js), so the theme object is the token source here —
 * the same reasoning DesignSystemModal.tsx documents for its swatches.
 */

/** Scene radii, in the same fan-out spirit as the SVG fallback. */
const ORBIT_RADII = [30, 44, 58, 72, 86, 100, 112, 124, 130] as const;
/** Small phones drop to these two orbits to keep the wheel legible. */
const COMPACT_ORBIT_RADII = [52, 108] as const;
const RASHI_RING_RADIUS = 148;
const NAKSHATRA_TICK_INNER = 134;

function orbitRadius(orbit: number, compact: boolean): number {
  if (compact) {
    // Two bands: inner bodies vs outer, by Chaldean index.
    return orbit <= 4 ? COMPACT_ORBIT_RADII[0] : COMPACT_ORBIT_RADII[1];
  }
  return ORBIT_RADII[Math.min(Math.max(orbit, 1), ORBIT_RADII.length) - 1];
}

/**
 * A line circle on the y=0 plane. `segmentCount` stays modest: rings are
 * redrawn per orbit index, never per frame.
 */
function OrbitRing({
  radius,
  opacity,
  color,
}: {
  radius: number;
  opacity: number;
  color: string;
}) {
  const geometry = useMemo(() => {
    const points: THREE.Vector3[] = [];
    const segments = 128;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(radius * Math.cos(theta), 0, radius * Math.sin(theta)));
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [radius]);

  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity,
      }),
    [color, opacity],
  );

  return <primitive object={new THREE.Line(geometry, material)} />;
}

/**
 * One graha orb. Eases toward the position derived from the incoming orbs
 * data on every change; it never moves on its own (no spin, no idle drift).
 */
function SkyOrb({
  orb,
  radius,
  colors,
}: {
  orb: OrreryOrb;
  radius: number;
  colors: { accent: string; foreground: string; background: string };
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const target = useMemo(() => {
    const { x, z } = orbPosition(orb.longitude, radius);
    return new THREE.Vector3(x, 0, z);
  }, [orb.longitude, radius]);

  // The initial position is set imperatively, ONCE, and never as a
  // declarative prop: R3F v9 diffs declarative props at commit and
  // `applyProps` would snap `group.position` to the new `target`
  // synchronously before any frame runs, killing the lerp below (orbs
  // teleporting on every refresh/scrub). After this effect the lerp owns
  // position exclusively.
  useLayoutEffect(() => {
    groupRef.current?.position.copy(target);
  }, []);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    // Frame-rate-independent ease (exponential smoothing). Runs only while
    // the position is not yet reached, so a settled wheel costs no frames.
    const distance = group.position.distanceTo(target);
    if (distance > 0.01) {
      const t = 1 - Math.exp(-6 * delta);
      group.position.lerp(target, t);
    }
  });

  const label = `${orb.name}, ${orb.signName}, ${orb.nakshatraName} pada ${orb.pada}`;

  return (
    <group
      ref={groupRef}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh scale={hovered ? 1.35 : 1}>
        <sphereGeometry args={[1.6, 24, 24]} />
        <meshStandardMaterial
          color={colors.foreground}
          emissive={colors.accent}
          emissiveIntensity={hovered ? 1.1 : 0.6}
          roughness={0.3}
          metalness={0.4}
        />
      </mesh>
      <Billboard position={[0, 3.2, 0]}>
        <Text
          fontSize={2.4}
          color={colors.accent}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.12}
          outlineColor={colors.background}
        >
          {orb.glyph}
        </Text>
      </Billboard>
      {/* Hover/tap detail, matching the graha list wording. */}
      <Billboard position={[0, -3.4, 0]} visible={hovered}>
        <Text
          fontSize={1.7}
          color={colors.foreground}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.1}
          outlineColor={colors.background}
        >
          {label}
        </Text>
      </Billboard>
    </group>
  );
}

/** The 12-rashi ring with glyph+name labels and 27 nakshatra ticks. */
function ZodiacRing({
  colors,
  compact,
}: {
  colors: { accent: string; foreground: string; background: string };
  compact: boolean;
}) {
  const ringGeometry = useMemo(() => {
    const points: THREE.Vector3[] = [];
    const segments = 180;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push(
        new THREE.Vector3(RASHI_RING_RADIUS * Math.cos(theta), 0, RASHI_RING_RADIUS * Math.sin(theta)),
      );
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, []);

  const ringMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: new THREE.Color(colors.accent),
        transparent: true,
        opacity: 0.5,
      }),
    [colors.accent],
  );

  const rashiLabels = useMemo(() => {
    return RASHI_LABELS.map((label, i) => {
      // Sign midpoint in orbPosition convention: 0 deg Aries at -z,
      // longitude increasing clockwise from above.
      const deg = i * 30 + 15;
      const { x, z } = orbPosition(deg, RASHI_RING_RADIUS + 12);
      return { ...label, position: [x, 0, z] as [number, number, number] };
    });
  }, []);

  const nakshatraTicks = useMemo(() => {
    // Small phones: one tick per nakshatra instead of four (one per pada),
    // a third of the line segments.
    const padas = compact ? 1 : 4;
    const ticks: { key: string; start: [number, number, number]; end: [number, number, number] }[] = [];
    for (let i = 0; i < 27; i++) {
      for (let p = 0; p < padas; p++) {
        const deg = i * (360 / 27) + p * (360 / 27) / padas;
        const inner = orbPosition(deg, NAKSHATRA_TICK_INNER);
        const outer = orbPosition(deg, RASHI_RING_RADIUS);
        ticks.push({
          key: `${i}-${p}`,
          start: [inner.x, 0, inner.z],
          end: [outer.x, 0, outer.z],
        });
      }
    }
    return ticks;
  }, [compact]);

  return (
    <group>
      <primitive object={new THREE.Line(ringGeometry, ringMaterial)} />
      {nakshatraTicks.map((tick) => (
        <NakshatraTick key={tick.key} start={tick.start} end={tick.end} color={colors.accent} />
      ))}
      {rashiLabels.map((label) => (
        <Billboard key={label.name} position={label.position}>
          <Text
            fontSize={5}
            color={colors.foreground}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.25}
            outlineColor={colors.background}
          >
            {`${label.symbol} ${label.name}`}
          </Text>
        </Billboard>
      ))}
    </group>
  );
}

/** One fine nakshatra/pada tick between the inner ring and the rashi ring. */
function NakshatraTick({
  start,
  end,
  color,
}: {
  start: [number, number, number];
  end: [number, number, number];
  color: string;
}) {
  const geometry = useMemo(
    () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...start), new THREE.Vector3(...end)]),
    [start, end],
  );
  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity: 0.22,
      }),
    [color],
  );
  return <primitive object={new THREE.Line(geometry, material)} />;
}

/** Earth at the geocentric centre. */
function Earth({
  colors,
}: {
  colors: { accent: string; foreground: string; background: string };
}) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[2.2, 24, 24]} />
        <meshStandardMaterial
          color={colors.accent}
          emissive={colors.accent}
          emissiveIntensity={0.7}
          roughness={0.3}
        />
      </mesh>
      <Billboard position={[0, 4.4, 0]}>
        <Text
          fontSize={2}
          color={colors.foreground}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.1}
          outlineColor={colors.background}
        >
          Earth
        </Text>
      </Billboard>
    </group>
  );
}

export default function SkyOrreryScene(props: { orbs: OrreryOrb[]; onContextLost: () => void }) {
  const { orbs, onContextLost } = props;
  const { theme } = useTheme();
  const palette = THEMES[theme].colors;

  const colors = useMemo(
    () => ({
      accent: palette.accent,
      foreground: palette.foreground,
      background: palette.background,
    }),
    [palette.accent, palette.foreground, palette.background],
  );

  // Small phones (CSS breakpoint ~sm): fewer orbit bands, fewer ticks and
  // stars, so the wheel stays legible and the GPU cost stays low.
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const uniqueOrbitRadii = useMemo(() => {
    return Array.from(new Set(orbs.map((orb) => orbitRadius(orb.orbit, compact))));
  }, [orbs, compact]);

  // WebGL context loss (GPU reset, tab restore, driver crash) must degrade
  // to the SVG wheel, not leave a dead canvas. The handler is read through
  // a ref so a re-render cannot re-run the `onCreated` wiring; Canvas has
  // no unmount cleanup for `onCreated`, so the listener lives on the canvas
  // element, which the browser discards with the unmounted DOM node.
  const handleContextLostRef = useRef(onContextLost);
  handleContextLostRef.current = onContextLost;

  const onCanvasCreated = useCallback(
    (state: { gl: THREE.WebGLRenderer }) => {
      attachContextLossHandler(state.gl.domElement, () => handleContextLostRef.current());
    },
    [],
  );

  return (
    <div
      data-testid="sky-orrery-scene"
      className="relative h-full w-full cursor-grab select-none active:cursor-grabbing"
    >
      {/* Camera framing (verified): distance sqrt(318^2 + 360^2) ~ 480 with
            fov 45 on a square container puts the 148-radius ring at NDC x
            [-0.74, +0.74], y [-0.64, +0.40] (labels ring at x 0.80) — the
            whole wheel fits with margin. The earlier [0, 150, 170] framing
            clipped the ring (NDC x ~1.8). maxDistance stays above the
            initial distance so OrbitControls never snaps the framing. */}
      <Canvas
        camera={{ position: [0, 318, 360], fov: 45 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={onCanvasCreated}
      >
        <ambientLight intensity={0.8} />
        {/* Warm key light at the geocentric centre; the tint follows the
            theme's warning token (a soft gold in both themes). */}
        <pointLight
          position={[0, 0, 0]}
          intensity={2}
          color={palette.warning}
          distance={400}
        />
        <directionalLight position={[60, 120, 80]} intensity={0.9} />

        {/* Ambient starfield — the only thing allowed to drift. */}
        <Stars
          radius={320}
          depth={80}
          count={compact ? 1200 : 2600}
          factor={5}
          saturation={0.4}
          fade
          speed={0.6}
        />

        <Earth colors={colors} />
        <ZodiacRing colors={colors} compact={compact} />
        {uniqueOrbitRadii.map((radius) => (
          <OrbitRing key={radius} radius={radius} opacity={0.3} color={colors.accent} />
        ))}
        {orbs.map((orb) => (
          <SkyOrb key={orb.name} orb={orb} radius={orbitRadius(orb.orbit, compact)} colors={colors} />
        ))}

        {/* Gentle tilt-limited controls: mostly a top-down wheel view, with
            a modest tilt range and zoom bounds; no pan. */}
        <OrbitControls
          enableDamping
          dampingFactor={0.08}
          enablePan={false}
          minDistance={90}
          maxDistance={560}
          minPolarAngle={0.35}
          maxPolarAngle={Math.PI / 3}
        />
      </Canvas>
    </div>
  );
}

/** Glyph+name pairs for the outer ring, Aries first (index = sign index). */
const RASHI_LABELS = [
  { name: "Aries", symbol: "♈" },
  { name: "Taurus", symbol: "♉" },
  { name: "Gemini", symbol: "♊" },
  { name: "Cancer", symbol: "♋" },
  { name: "Leo", symbol: "♌" },
  { name: "Virgo", symbol: "♍" },
  { name: "Libra", symbol: "♎" },
  { name: "Scorpio", symbol: "♏" },
  { name: "Sagittarius", symbol: "♐" },
  { name: "Capricorn", symbol: "♑" },
  { name: "Aquarius", symbol: "♒" },
  { name: "Pisces", symbol: "♓" },
] as const;
