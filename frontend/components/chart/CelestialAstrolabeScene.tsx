"use client";

import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars, Billboard, Text } from "@react-three/drei";
import * as THREE from "three";

import {
  computePlanetPositions,
  houseCuspsToCartesian,
  ZODIAC_SIGNS,
  type CelestialPlanetPosition,
} from "@/lib/celestial-coordinates";
import type { ChartData, ChartPlanet } from "@/types/chart";

interface CelestialSceneProps {
  chart: ChartData;
  selectedPlanet: ChartPlanet | null;
  onSelectPlanet: (planet: ChartPlanet) => void;
  showHouseRays?: boolean;
  showOrbits?: boolean;
}

// ---------------------------------------------------------------------------
// 1. Concentric Planetary Orbit Line
// ---------------------------------------------------------------------------
function OrbitRing({ radius, color = "#64748b" }: { radius: number; color?: string }) {
  const points = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 120;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(radius * Math.cos(theta), 0, radius * Math.sin(theta)));
    }
    return pts;
  }, [radius]);

  const lineGeometry = useMemo(() => {
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [points]);

  return (
    <primitive object={new THREE.Line(
      lineGeometry,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.38 })
    )} />
  );
}

// ---------------------------------------------------------------------------
// 2. Zodiac Ring with 12 Sign Markers & Arcs
// ---------------------------------------------------------------------------
function ZodiacOuterSphere({ radius = 32 }: { radius?: number }) {
  // 12 Constellation Markers
  const signMarkers = useMemo(() => {
    return ZODIAC_SIGNS.map((sign) => {
      // Middle of the sign
      const midDeg = sign.startDeg + 15;
      const theta = (midDeg * Math.PI) / 180;
      const x = radius * Math.cos(theta);
      const z = radius * Math.sin(theta);
      return { ...sign, position: [x, 0.4, z] as [number, number, number] };
    });
  }, [radius]);

  // Outer circle border
  const circlePoints = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 144;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(radius * Math.cos(theta), 0, radius * Math.sin(theta)));
    }
    return pts;
  }, [radius]);

  const circleGeom = useMemo(() => new THREE.BufferGeometry().setFromPoints(circlePoints), [circlePoints]);

  return (
    <group>
      {/* Outer Ecliptic Boundary */}
      <primitive object={new THREE.Line(
        circleGeom,
        new THREE.LineBasicMaterial({ color: "#e2e8f0", transparent: true, opacity: 0.55 })
      )} />

      {/* 12 Zodiac Text / Glyph Labels */}
      {signMarkers.map((s) => (
        <Billboard key={s.name} position={s.position}>
          <Text
            fontSize={1.35}
            color={s.color}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.06}
            outlineColor="#0b0f19"
          >
            {`${s.symbol} ${s.sanskrit}`}
          </Text>
        </Billboard>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 3. Vedic House Rays (Bhava Cusps)
// ---------------------------------------------------------------------------
function HouseRays({ cusps, radius = 32 }: { cusps: number[]; radius?: number }) {
  const cuspLines = useMemo(() => {
    return houseCuspsToCartesian(cusps, radius).map(({ house, point }) => {
      const pts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(point[0], point[1], point[2]),
      ];
      const geom = new THREE.BufferGeometry().setFromPoints(pts);
      return { house, geom, endPoint: point };
    });
  }, [cusps, radius]);

  return (
    <group>
      {cuspLines.map(({ house, geom, endPoint }) => (
        <group key={house}>
          <primitive object={new THREE.Line(
            geom,
            new THREE.LineBasicMaterial({ color: "#f59e0b", transparent: true, opacity: 0.38 })
          )} />
          <Billboard position={[endPoint[0] * 1.07, 0.2, endPoint[2] * 1.07]}>
            <Text
              fontSize={0.95}
              color="#fbbf24"
              anchorX="center"
              anchorY="middle"
              outlineWidth={0.05}
              outlineColor="#0b0f19"
            >
              {`H${house}`}
            </Text>
          </Billboard>
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 4. Interactive Celestial Body (Planet Sphere + Label)
// ---------------------------------------------------------------------------
function PlanetMesh({
  data,
  isSelected,
  onSelect,
}: {
  data: CelestialPlanetPosition;
  isSelected: boolean;
  onSelect: (planet: ChartPlanet) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const meshRef = useRef<THREE.Mesh>(null);

  // Subtle pulsing rotation for glowing bodies
  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.5;
    }
  });

  const { planet, styling, position } = data;
  const scale = isSelected ? 1.35 : hovered ? 1.2 : 1.0;

  return (
    <group position={position}>
      {/* Clickable & Hoverable Sphere */}
      <mesh
        ref={meshRef}
        scale={scale}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(planet);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <sphereGeometry args={[styling.size, 32, 32]} />
        <meshStandardMaterial
          color={styling.color}
          emissive={styling.emissive}
          emissiveIntensity={isSelected ? 1.4 : hovered ? 1.1 : 0.75}
          roughness={0.2}
          metalness={0.6}
        />
      </mesh>

      {/* Saturn's Planetary Ring */}
      {planet.name === "Saturn" && (
        <mesh rotation={[Math.PI / 3, 0.2, 0]}>
          <ringGeometry args={[styling.size * 1.35, styling.size * 2.1, 48]} />
          <meshStandardMaterial
            color="#c7d2fe"
            emissive="#4338ca"
            emissiveIntensity={0.5}
            side={THREE.DoubleSide}
            transparent
            opacity={0.8}
          />
        </mesh>
      )}

      {/* Sun's Luminous Corona Aura */}
      {planet.name === "Sun" && (
        <mesh scale={1.25}>
          <sphereGeometry args={[styling.size, 24, 24]} />
          <meshBasicMaterial
            color="#fbbf24"
            transparent
            opacity={0.22}
            side={THREE.BackSide}
          />
        </mesh>
      )}

      {/* Orbit Selection Halo */}
      {isSelected && (
        <mesh scale={scale * 1.35} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[styling.size * 1.15, styling.size * 1.32, 36]} />
          <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} transparent opacity={0.85} />
        </mesh>
      )}

      {/* Hover Pulse Ring */}
      {hovered && !isSelected && (
        <mesh scale={1.22} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[styling.size * 1.1, styling.size * 1.22, 32]} />
          <meshBasicMaterial color={styling.color} side={THREE.DoubleSide} transparent opacity={0.6} />
        </mesh>
      )}

      {/* Floating Name & Degree Label with dark outline for crisp contrast */}
      <Billboard position={[0, styling.size + 1.6, 0]}>
        <Text
          fontSize={1.05}
          color={isSelected ? "#ffffff" : hovered ? "#fde047" : styling.color}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.06}
          outlineColor="#090d16"
        >
          {`${styling.symbol} ${planet.name}`}
        </Text>
        <Text
          position={[0, -0.85, 0]}
          fontSize={0.7}
          color="#cbd5e1"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.04}
          outlineColor="#090d16"
        >
          {`${planet.sign_name.slice(0, 3)} ${planet.degree_in_sign.toFixed(1)}°`}
        </Text>
      </Billboard>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 5. Central Birth Observer Node (Earth / Lagna Origin)
// ---------------------------------------------------------------------------
function CenterObserver() {
  return (
    <group position={[0, 0, 0]}>
      <mesh>
        <sphereGeometry args={[1.5, 28, 28]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.85}
          roughness={0.25}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.8, 2.1, 32]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
      <Billboard position={[0, 2.4, 0]}>
        <Text
          fontSize={0.75}
          color="#7dd3fc"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.05}
          outlineColor="#090d16"
        >
          Observer (Birth Point)
        </Text>
      </Billboard>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Main 3D Canvas Scene
// ---------------------------------------------------------------------------
export default function CelestialAstrolabeScene({
  chart,
  selectedPlanet,
  onSelectPlanet,
  showHouseRays = true,
  showOrbits = true,
}: CelestialSceneProps) {
  const planetPositions = useMemo(() => {
    return computePlanetPositions(chart.planets);
  }, [chart.planets]);

  const uniqueOrbits = useMemo(() => {
    const radii = new Set(planetPositions.map((p) => p.orbitRadius));
    return Array.from(radii);
  }, [planetPositions]);

  return (
    <div
      className="w-full h-full min-h-full relative cursor-grab active:cursor-grabbing select-none"
      data-testid="celestial-astrolabe-canvas"
    >
      <Canvas
        camera={{ position: [0, 26, 36], fov: 46 }}
        gl={{ antialias: true, alpha: true }}
        style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
      >
        {/* Ambient & Directed Celestial Lighting */}
        <ambientLight intensity={0.7} />
        <pointLight position={[0, 0, 0]} intensity={2.2} color="#fef08a" distance={100} />
        <directionalLight position={[15, 30, 20]} intensity={1.0} />
        <directionalLight position={[-15, -20, -20]} intensity={0.5} color="#818cf8" />

        {/* Ambient Starfield */}
        <Stars radius={120} depth={60} count={3500} factor={4} saturation={0.5} fade speed={0.8} />

        {/* Center Birth Location */}
        <CenterObserver />

        {/* Outer Zodiac Constellation Sphere */}
        <ZodiacOuterSphere radius={32} />

        {/* Vedic House Rays (Bhava Cusps) */}
        {showHouseRays && chart.house_cusps?.cusps && (
          <HouseRays cusps={chart.house_cusps.cusps} radius={32} />
        )}

        {/* Planetary Orbits */}
        {showOrbits && uniqueOrbits.map((radius) => (
          <OrbitRing key={radius} radius={radius} />
        ))}

        {/* Active Celestial Bodies */}
        {planetPositions.map((pos) => (
          <PlanetMesh
            key={pos.planet.name}
            data={pos}
            isSelected={selectedPlanet?.name === pos.planet.name}
            onSelect={onSelectPlanet}
          />
        ))}

        {/* Interactive Camera Orbit Controls */}
        <OrbitControls
          enableDamping
          dampingFactor={0.06}
          maxDistance={75}
          minDistance={8}
          maxPolarAngle={Math.PI / 2 + 0.3}
          minPolarAngle={0.1}
        />
      </Canvas>
    </div>
  );
}
