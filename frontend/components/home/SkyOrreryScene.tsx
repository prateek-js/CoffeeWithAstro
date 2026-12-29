"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Billboard, OrbitControls, Stars, Text } from "@react-three/drei";
import * as THREE from "three";

import { orbPosition, type OrreryOrb } from "@/lib/live-sky";
import { attachContextLossHandler } from "@/lib/webgl-context-loss";
import { THEMES } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme-provider";

const ORBIT_RADII = [32, 46, 60, 74, 88, 102, 114, 126, 134] as const;
const COMPACT_ORBIT_RADII = [52, 108] as const;
const RASHI_RING_RADIUS = 148;
const NAKSHATRA_TICK_INNER = 136;

const ORB_TINTS: Record<string, string> = {
  Sun: "#f59e0b",
  Moon: "#f1f5f9",
  Mars: "#ea580c",
  Mercury: "#10b981",
  Jupiter: "#eab308",
  Venus: "#f472b6",
  Saturn: "#94a3b8",
  Rahu: "#a78bfa",
  Ketu: "#c084fc",
};

function orbitRadius(orbit: number, compact: boolean): number {
  if (compact) {
    return orbit <= 4 ? COMPACT_ORBIT_RADII[0] : COMPACT_ORBIT_RADII[1];
  }
  return ORBIT_RADII[Math.min(Math.max(orbit, 1), ORBIT_RADII.length) - 1];
}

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

function RadialLine({
  start,
  end,
  color,
  opacity,
}: {
  start: [number, number, number];
  end: [number, number, number];
  color: string;
  opacity: number;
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
        opacity,
      }),
    [color, opacity],
  );
  return <primitive object={new THREE.Line(geometry, material)} />;
}

function SkyOrb({
  orb,
  radius,
  colors,
  isSelected,
  onSelect,
}: {
  orb: OrreryOrb;
  radius: number;
  colors: { accent: string; foreground: string; background: string };
  isSelected: boolean;
  onSelect?: (name: string) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const target = useMemo(() => {
    const { x, z } = orbPosition(orb.longitude, radius);
    return new THREE.Vector3(x, 0, z);
  }, [orb.longitude, radius]);

  useLayoutEffect(() => {
    groupRef.current?.position.copy(target);
  }, []);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const distance = group.position.distanceTo(target);
    if (distance > 0.01) {
      const t = 1 - Math.exp(-6 * delta);
      group.position.lerp(target, t);
    }
  });

  const tint = ORB_TINTS[orb.name] ?? colors.accent;
  const emphasized = hovered || isSelected;
  const detailLabel = `${orb.signName} · ${orb.nakshatraName} P${orb.pada}`;

  return (
    <group
      ref={groupRef}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(orb.name);
      }}
    >
      <mesh scale={emphasized ? 1.45 : 1}>
        <sphereGeometry args={[2.1, 24, 24]} />
        <meshStandardMaterial
          color={tint}
          emissive={tint}
          emissiveIntensity={emphasized ? 1.0 : 0.45}
          roughness={0.3}
          metalness={0.35}
        />
      </mesh>
      <Billboard position={[0, 4.8, 0]}>
        <Text
          fontSize={emphasized ? 4.4 : 3.6}
          color={emphasized ? colors.accent : colors.foreground}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.22}
          outlineColor={colors.background}
        >
          {`${orb.glyph} ${orb.name}`}
        </Text>
      </Billboard>
      <Billboard position={[0, -4.6, 0]} visible={emphasized}>
        <Text
          fontSize={2.8}
          color={colors.foreground}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.18}
          outlineColor={colors.background}
        >
          {detailLabel}
        </Text>
      </Billboard>
    </group>
  );
}

function ZodiacRing({
  colors,
  compact,
  selectedSignIndex,
}: {
  colors: { accent: string; foreground: string; background: string };
  compact: boolean;
  selectedSignIndex: number;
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
        opacity: 0.55,
      }),
    [colors.accent],
  );

  const rashiLabels = useMemo(() => {
    return RASHI_LABELS.map((label, i) => {
      const deg = i * 30 + 15;
      const { x, z } = orbPosition(deg, RASHI_RING_RADIUS + 14);
      return { ...label, index: i, position: [x, 0, z] as [number, number, number] };
    });
  }, []);

  const signSpokes = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const deg = i * 30;
      const inner = orbPosition(deg, 20);
      const outer = orbPosition(deg, RASHI_RING_RADIUS);
      return {
        key: `spoke-${i}`,
        start: [inner.x, 0, inner.z] as [number, number, number],
        end: [outer.x, 0, outer.z] as [number, number, number],
      };
    });
  }, []);

  const nakshatraTicks = useMemo(() => {
    const padas = compact ? 1 : 2;
    const ticks: { key: string; start: [number, number, number]; end: [number, number, number] }[] = [];
    for (let i = 0; i < 27; i++) {
      for (let p = 0; p < padas; p++) {
        const deg = i * (360 / 27) + (p * (360 / 27)) / padas;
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
      {signSpokes.map((spoke) => (
        <RadialLine
          key={spoke.key}
          start={spoke.start}
          end={spoke.end}
          color={colors.foreground}
          opacity={0.18}
        />
      ))}
      {nakshatraTicks.map((tick) => (
        <RadialLine
          key={tick.key}
          start={tick.start}
          end={tick.end}
          color={colors.accent}
          opacity={0.24}
        />
      ))}
      {rashiLabels.map((label) => {
        const active = label.index === selectedSignIndex;
        return (
          <Billboard key={label.name} position={label.position}>
            <Text
              fontSize={active ? 6.2 : 5.2}
              color={active ? colors.accent : colors.foreground}
              anchorX="center"
              anchorY="middle"
              outlineWidth={0.28}
              outlineColor={colors.background}
            >
              {`${label.symbol} ${label.name}`}
            </Text>
          </Billboard>
        );
      })}
    </group>
  );
}

function Earth({
  colors,
}: {
  colors: { accent: string; foreground: string; background: string };
}) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[3.0, 24, 24]} />
        <meshStandardMaterial
          color={colors.accent}
          emissive={colors.accent}
          emissiveIntensity={0.65}
          roughness={0.3}
        />
      </mesh>
      <Billboard position={[0, 6.0, 0]}>
        <Text
          fontSize={3.4}
          color={colors.foreground}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.18}
          outlineColor={colors.background}
        >
          Earth
        </Text>
      </Billboard>
    </group>
  );
}

export default function SkyOrreryScene(props: {
  orbs: OrreryOrb[];
  onContextLost: () => void;
  selectedOrbName?: string | null;
  onSelectOrb?: (name: string) => void;
}) {
  const { orbs, onContextLost, selectedOrbName = null, onSelectOrb } = props;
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

  const selectedOrb = useMemo(
    () => (selectedOrbName ? orbs.find((o) => o.name === selectedOrbName) ?? null : null),
    [orbs, selectedOrbName],
  );
  const selectedSignIndex = selectedOrb
    ? Math.floor((((selectedOrb.longitude % 360) + 360) % 360) / 30)
    : -1;

  const selectedSightline = useMemo(() => {
    if (!selectedOrb) return null;
    const rim = orbPosition(selectedOrb.longitude, RASHI_RING_RADIUS);
    return {
      start: [0, 0.2, 0] as [number, number, number],
      end: [rim.x, 0.2, rim.z] as [number, number, number],
    };
  }, [selectedOrb]);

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
      <Canvas
        camera={{ position: [0, 390, 220], fov: 44 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={onCanvasCreated}
      >
        <ambientLight intensity={0.85} />
        <pointLight
          position={[0, 0, 0]}
          intensity={2}
          color={palette.warning}
          distance={420}
        />
        <directionalLight position={[60, 120, 80]} intensity={0.9} />

        <Stars
          radius={320}
          depth={80}
          count={compact ? 900 : 1800}
          factor={4.5}
          saturation={0.3}
          fade
          speed={0.4}
        />

        <Earth colors={colors} />
        <ZodiacRing colors={colors} compact={compact} selectedSignIndex={selectedSignIndex} />
        {uniqueOrbitRadii.map((radius) => (
          <OrbitRing key={radius} radius={radius} opacity={0.2} color={colors.accent} />
        ))}
        {selectedSightline && (
          <RadialLine
            start={selectedSightline.start}
            end={selectedSightline.end}
            color={colors.accent}
            opacity={0.75}
          />
        )}
        {orbs.map((orb) => (
          <SkyOrb
            key={orb.name}
            orb={orb}
            radius={orbitRadius(orb.orbit, compact)}
            colors={colors}
            isSelected={selectedOrbName === orb.name}
            onSelect={onSelectOrb}
          />
        ))}

        <OrbitControls
          enableDamping
          dampingFactor={0.08}
          enablePan={false}
          minDistance={120}
          maxDistance={580}
          minPolarAngle={0.22}
          maxPolarAngle={Math.PI / 3}
        />
      </Canvas>
    </div>
  );
}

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
