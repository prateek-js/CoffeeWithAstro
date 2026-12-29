"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "@/lib/theme-provider";

interface Star {
  x: number;
  y: number;
  size: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  depth: number; // 1 to 3 for parallax
  colorType: "white" | "gold" | "crema" | "blue";
}

interface ConstellationEdge {
  starA: number;
  starB: number;
  alpha: number;
}

interface Meteor {
  x: number;
  y: number;
  length: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface PlanetRenderConfig {
  name: string;
  sanskrit: string;
  symbol: string;
  radiusRatio: number;
  speed: number;
  size: number;
  colorDark: string;
  glowDark: string;
  colorLight: string;
  glowLight: string;
  hasRing?: boolean;
  hasMoon?: boolean;
  isRetrograde?: boolean;
  isDashedOrbit?: boolean;
  inclinationTilt?: number;
}

const PLANETS: PlanetRenderConfig[] = [
  {
    name: "Mercury",
    sanskrit: "Budha",
    symbol: "☿",
    radiusRatio: 0.12,
    speed: 0.024,
    size: 3.5,
    colorDark: "#10b981",
    glowDark: "rgba(16, 185, 129, 0.45)",
    colorLight: "#059669",
    glowLight: "rgba(5, 150, 105, 0.3)",
  },
  {
    name: "Venus",
    sanskrit: "Shukra",
    symbol: "♀",
    radiusRatio: 0.18,
    speed: 0.017,
    size: 5.2,
    colorDark: "#f472b6",
    glowDark: "rgba(244, 114, 182, 0.5)",
    colorLight: "#db2777",
    glowLight: "rgba(219, 39, 119, 0.3)",
  },
  {
    name: "Earth & Moon",
    sanskrit: "Chandra",
    symbol: "⊕",
    radiusRatio: 0.25,
    speed: 0.012,
    size: 5.8,
    colorDark: "#38bdf8",
    glowDark: "rgba(56, 189, 248, 0.5)",
    colorLight: "#0284c7",
    glowLight: "rgba(2, 132, 199, 0.3)",
    hasMoon: true,
  },
  {
    name: "Mars",
    sanskrit: "Mangala",
    symbol: "♂",
    radiusRatio: 0.33,
    speed: 0.009,
    size: 4.8,
    colorDark: "#ef4444",
    glowDark: "rgba(239, 68, 68, 0.55)",
    colorLight: "#dc2626",
    glowLight: "rgba(220, 38, 38, 0.35)",
  },
  {
    name: "Jupiter",
    sanskrit: "Guru",
    symbol: "♃",
    radiusRatio: 0.43,
    speed: 0.0055,
    size: 9.5,
    colorDark: "#fbbf24",
    glowDark: "rgba(251, 191, 36, 0.6)",
    colorLight: "#d97706",
    glowLight: "rgba(217, 119, 6, 0.35)",
  },
  {
    name: "Saturn",
    sanskrit: "Shani",
    symbol: "♄",
    radiusRatio: 0.54,
    speed: 0.0035,
    size: 7.5,
    colorDark: "#818cf8",
    glowDark: "rgba(129, 140, 248, 0.55)",
    colorLight: "#6366f1",
    glowLight: "rgba(99, 102, 241, 0.3)",
    hasRing: true,
  },
  {
    name: "Rahu",
    sanskrit: "Rahu",
    symbol: "☊",
    radiusRatio: 0.65,
    speed: -0.0022, // Vedic retrograde node
    size: 4.2,
    colorDark: "#a78bfa",
    glowDark: "rgba(167, 139, 250, 0.45)",
    colorLight: "#7c3aed",
    glowLight: "rgba(124, 58, 237, 0.25)",
    isRetrograde: true,
    isDashedOrbit: true,
    inclinationTilt: 0.2,
  },
  {
    name: "Ketu",
    sanskrit: "Ketu",
    symbol: "☋",
    radiusRatio: 0.65,
    speed: -0.0022, // Vedic retrograde node opposite Rahu
    size: 4.2,
    colorDark: "#94a3b8",
    glowDark: "rgba(148, 163, 184, 0.45)",
    colorLight: "#64748b",
    glowLight: "rgba(100, 116, 139, 0.25)",
    isRetrograde: true,
    isDashedOrbit: true,
    inclinationTilt: 0.2,
  },
];

export function CosmicCanvasBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const isLight = theme === "latte-light";
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Starfield
    const stars: Star[] = [];
    const numStars = isLight ? 160 : 260;
    const constellationEdges: ConstellationEdge[] = [];

    // Meteors / Shooting stars
    const meteors: Meteor[] = [];
    let nextMeteorTime = performance.now() + 6000;

    // Mouse Parallax
    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;

    // Planet angles initialized with distinct natural offsets
    const planetAngles = PLANETS.map((p, i) => {
      if (p.name === "Ketu") {
        // Ketu is exactly 180 degrees opposite Rahu
        return (i * 0.9 + Math.PI) % (Math.PI * 2);
      }
      return (i * 0.85 + 0.4) % (Math.PI * 2);
    });

    const onMouseMove = (e: MouseEvent) => {
      targetMouseX = e.clientX / window.innerWidth - 0.5;
      targetMouseY = e.clientY / window.innerHeight - 0.5;
    };

    const getThemeColors = () => {
      const styles = getComputedStyle(document.documentElement);
      const primary = styles.getPropertyValue("--primary").trim();
      const accent = styles.getPropertyValue("--accent").trim();
      return {
        primary: primary || (isLight ? "#9a4e1c" : "#d97706"),
        accent: accent || (isLight ? "#c8741e" : "#f5b041"),
        bgRgb: isLight ? "250, 246, 240" : "19, 12, 8",
      };
    };

    const initStars = () => {
      stars.length = 0;
      const types: Star["colorType"][] = ["white", "gold", "crema", "blue"];

      for (let i = 0; i < numStars; i++) {
        const rand = Math.random();
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: Math.random() * 1.5 + 0.5,
          baseAlpha: Math.random() * 0.5 + 0.25,
          twinkleSpeed: Math.random() * 1.8 + 0.8,
          twinklePhase: Math.random() * Math.PI * 2,
          depth: Math.random() * 2 + 1,
          colorType:
            rand > 0.65 ? "gold" : rand > 0.4 ? "crema" : rand > 0.2 ? "white" : "blue",
        });
      }

      // Generate a few subtle constellation segments
      constellationEdges.length = 0;
      const maxDist = Math.min(width, height) * 0.12;
      for (let i = 0; i < Math.min(stars.length, 60); i++) {
        for (let j = i + 1; j < Math.min(stars.length, 60); j++) {
          const dx = stars[i].x - stars[j].x;
          const dy = stars[i].y - stars[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < maxDist && Math.random() > 0.88 && constellationEdges.length < 18) {
            constellationEdges.push({
              starA: i,
              starB: j,
              alpha: Math.random() * 0.12 + 0.05,
            });
          }
        }
      }
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.scale(dpr, dpr);
      initStars();
    };

    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // Parallax smooth interpolation
      currentMouseX += (targetMouseX - currentMouseX) * 0.04;
      currentMouseY += (targetMouseY - currentMouseY) * 0.04;

      const { bgRgb, primary, accent } = getThemeColors();

      // Clear with background color wash
      ctx.clearRect(0, 0, width, height);

      // Deep space background wash
      ctx.fillStyle = isLight
        ? `rgba(${bgRgb}, 0.92)`
        : `rgba(${bgRgb}, 0.88)`;
      ctx.fillRect(0, 0, width, height);

      // Soft ambient nebula glows in cosmic corners
      const nebulaA = ctx.createRadialGradient(
        width * 0.2 + currentMouseX * 50,
        height * 0.25 + currentMouseY * 50,
        0,
        width * 0.2,
        height * 0.25,
        Math.min(width, height) * 0.55,
      );
      nebulaA.addColorStop(
        0,
        isLight ? "rgba(217, 119, 6, 0.07)" : "rgba(245, 158, 11, 0.11)",
      );
      nebulaA.addColorStop(1, "transparent");
      ctx.fillStyle = nebulaA;
      ctx.beginPath();
      ctx.arc(width * 0.2, height * 0.25, Math.min(width, height) * 0.55, 0, Math.PI * 2);
      ctx.fill();

      const nebulaB = ctx.createRadialGradient(
        width * 0.8 - currentMouseX * 50,
        height * 0.75 - currentMouseY * 50,
        0,
        width * 0.8,
        height * 0.75,
        Math.min(width, height) * 0.65,
      );
      nebulaB.addColorStop(
        0,
        isLight ? "rgba(184, 93, 25, 0.06)" : "rgba(129, 140, 248, 0.09)",
      );
      nebulaB.addColorStop(1, "transparent");
      ctx.fillStyle = nebulaB;
      ctx.beginPath();
      ctx.arc(width * 0.8, height * 0.75, Math.min(width, height) * 0.65, 0, Math.PI * 2);
      ctx.fill();

      // Draw faint constellation lines
      constellationEdges.forEach(({ starA, starB, alpha }) => {
        const sA = stars[starA];
        const sB = stars[starB];
        if (!sA || !sB) return;

        const pulse = 0.6 + 0.4 * Math.sin(now * 0.0015 + sA.twinklePhase);
        ctx.beginPath();
        ctx.moveTo(sA.x + currentMouseX * sA.depth * 10, sA.y + currentMouseY * sA.depth * 10);
        ctx.lineTo(sB.x + currentMouseX * sB.depth * 10, sB.y + currentMouseY * sB.depth * 10);
        ctx.strokeStyle = isLight
          ? `rgba(184, 93, 25, ${alpha * pulse * 0.8})`
          : `rgba(245, 158, 11, ${alpha * pulse})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });

      // Draw Twinkling Stars
      stars.forEach((star) => {
        const pulse = Math.sin(now * 0.001 * star.twinkleSpeed + star.twinklePhase);
        const currentAlpha = Math.max(0.1, Math.min(0.95, star.baseAlpha + pulse * 0.28));
        const px = star.x + currentMouseX * star.depth * 12;
        const py = star.y + currentMouseY * star.depth * 12;

        if (px >= 0 && px <= width && py >= 0 && py <= height) {
          ctx.beginPath();
          ctx.arc(px, py, star.size, 0, Math.PI * 2);

          if (isLight) {
            if (star.colorType === "gold") {
              ctx.fillStyle = `rgba(217, 119, 6, ${currentAlpha * 0.75})`;
            } else if (star.colorType === "crema") {
              ctx.fillStyle = `rgba(184, 93, 25, ${currentAlpha * 0.65})`;
            } else {
              ctx.fillStyle = `rgba(110, 75, 45, ${currentAlpha * 0.45})`;
            }
          } else {
            if (star.colorType === "gold") {
              ctx.fillStyle = `rgba(245, 158, 11, ${currentAlpha})`;
            } else if (star.colorType === "crema") {
              ctx.fillStyle = `rgba(254, 243, 199, ${currentAlpha})`;
            } else if (star.colorType === "blue") {
              ctx.fillStyle = `rgba(186, 230, 253, ${currentAlpha})`;
            } else {
              ctx.fillStyle = `rgba(255, 255, 255, ${currentAlpha})`;
            }
          }
          ctx.fill();
        }
      });

      // Meteors (Occasional shooting stars)
      if (now > nextMeteorTime) {
        nextMeteorTime = now + Math.random() * 8000 + 7000;
        const startX = Math.random() * width * 0.75;
        const startY = Math.random() * height * 0.35;
        const angle = Math.PI / 4 + (Math.random() - 0.5) * 0.25;
        const speed = Math.random() * 400 + 450;
        meteors.push({
          x: startX,
          y: startY,
          length: Math.random() * 70 + 60,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 0.65,
          color: isLight ? "#d97706" : "#fef08a",
        });
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.life += dt;
        if (m.life >= m.maxLife) {
          meteors.splice(i, 1);
          continue;
        }

        m.x += m.vx * dt;
        m.y += m.vy * dt;

        const progress = m.life / m.maxLife;
        const alpha = Math.sin(progress * Math.PI) * (isLight ? 0.45 : 0.8);

        const tailX = m.x - (m.vx / 450) * m.length;
        const tailY = m.y - (m.vy / 450) * m.length;

        const meteorGrad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        meteorGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        meteorGrad.addColorStop(0.3, isLight ? `rgba(217, 119, 6, ${alpha * 0.8})` : `rgba(245, 158, 11, ${alpha * 0.8})`);
        meteorGrad.addColorStop(1, "transparent");

        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tailX, tailY);
        ctx.strokeStyle = meteorGrad;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // =====================================================================
      // REAL PLANETARY SYSTEM MOVING IN THE COSMIC SKY
      // =====================================================================
      const centerX = width * 0.5 + currentMouseX * 35;
      const centerY = height * 0.5 + currentMouseY * 35;
      const maxSystemRadius = Math.min(width, height) * 0.48;
      const tiltAngle = -0.22; // ~13 degrees celestial perspective inclination
      const ellipseRatio = 0.55; // 3D perspective flattening

      // 1. Central Sun (Surya)
      const sunCoreRadius = Math.max(12, Math.min(18, width * 0.014));
      const sunPulse = 1.0 + 0.08 * Math.sin(now * 0.002);

      // Sun Outer Corona Flare
      const coronaGrad = ctx.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        sunCoreRadius * 4.2 * sunPulse,
      );
      coronaGrad.addColorStop(0, isLight ? "rgba(245, 158, 11, 0.4)" : "rgba(245, 158, 11, 0.6)");
      coronaGrad.addColorStop(0.35, isLight ? "rgba(217, 119, 6, 0.2)" : "rgba(217, 119, 6, 0.35)");
      coronaGrad.addColorStop(0.75, isLight ? "rgba(184, 93, 25, 0.08)" : "rgba(234, 88, 12, 0.12)");
      coronaGrad.addColorStop(1, "transparent");

      ctx.fillStyle = coronaGrad;
      ctx.beginPath();
      ctx.arc(centerX, centerY, sunCoreRadius * 4.2 * sunPulse, 0, Math.PI * 2);
      ctx.fill();

      // Sun Core
      const sunCoreGrad = ctx.createRadialGradient(
        centerX - 2,
        centerY - 2,
        0,
        centerX,
        centerY,
        sunCoreRadius,
      );
      sunCoreGrad.addColorStop(0, "#ffffff");
      sunCoreGrad.addColorStop(0.4, isLight ? "#fbbf24" : "#fef08a");
      sunCoreGrad.addColorStop(0.85, isLight ? "#d97706" : "#f59e0b");
      sunCoreGrad.addColorStop(1, "#b45309");

      ctx.fillStyle = sunCoreGrad;
      ctx.beginPath();
      ctx.arc(centerX, centerY, sunCoreRadius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle Sunbeam ring
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(now * 0.0003);
      ctx.strokeStyle = isLight ? "rgba(217, 119, 6, 0.25)" : "rgba(245, 158, 11, 0.35)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, sunCoreRadius * 1.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 2. Orbits and Moving Celestial Planets
      PLANETS.forEach((planet, index) => {
        // Advance planetary orbit angle
        planetAngles[index] += planet.speed * dt;
        const theta = planetAngles[index];

        const orbitRadiusX = maxSystemRadius * planet.radiusRatio * 2.1;
        const orbitRadiusY = orbitRadiusX * ellipseRatio;
        const rot = tiltAngle + (planet.inclinationTilt || 0);

        // Draw Elliptical Orbit Track
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, orbitRadiusX, orbitRadiusY, rot, 0, Math.PI * 2);

        if (planet.isDashedOrbit) {
          ctx.setLineDash([4, 8]);
          ctx.strokeStyle = isLight
            ? "rgba(124, 58, 237, 0.12)"
            : "rgba(167, 139, 250, 0.16)";
          ctx.lineWidth = 1.0;
        } else {
          ctx.setLineDash([]);
          ctx.strokeStyle = isLight
            ? "rgba(180, 130, 90, 0.12)"
            : "rgba(245, 230, 210, 0.11)";
          ctx.lineWidth = 1.0;
        }
        ctx.stroke();
        ctx.restore();

        // Calculate 2D coordinate on rotated ellipse:
        // x0 = a * cos(theta), y0 = b * sin(theta)
        // x = cx + x0*cos(rot) - y0*sin(rot)
        // y = cy + x0*sin(rot) + y0*cos(rot)
        const unrotatedX = orbitRadiusX * Math.cos(theta);
        const unrotatedY = orbitRadiusY * Math.sin(theta);
        const planetX = centerX + unrotatedX * Math.cos(rot) - unrotatedY * Math.sin(rot);
        const planetY = centerY + unrotatedX * Math.sin(rot) + unrotatedY * Math.cos(rot);

        // Planet Glow Halo
        const glowColor = isLight ? planet.glowLight : planet.glowDark;
        const haloRadius = planet.size * 2.8;
        const planetHalo = ctx.createRadialGradient(
          planetX,
          planetY,
          0,
          planetX,
          planetY,
          haloRadius,
        );
        planetHalo.addColorStop(0, glowColor);
        planetHalo.addColorStop(1, "transparent");

        ctx.fillStyle = planetHalo;
        ctx.beginPath();
        ctx.arc(planetX, planetY, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        // Special feature: Saturn's Planetary Ring
        if (planet.hasRing) {
          ctx.save();
          ctx.translate(planetX, planetY);
          ctx.rotate(rot - 0.35);
          ctx.beginPath();
          ctx.ellipse(0, 0, planet.size * 2.2, planet.size * 0.75, 0, 0, Math.PI * 2);
          ctx.strokeStyle = isLight ? "rgba(99, 102, 241, 0.45)" : "rgba(199, 210, 254, 0.7)";
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
        }

        // Planet Sphere Body
        const planetColor = isLight ? planet.colorLight : planet.colorDark;
        const sphereGrad = ctx.createRadialGradient(
          planetX - planet.size * 0.35,
          planetY - planet.size * 0.35,
          0,
          planetX,
          planetY,
          planet.size,
        );
        sphereGrad.addColorStop(0, "#ffffff");
        sphereGrad.addColorStop(0.35, planetColor);
        sphereGrad.addColorStop(1, isLight ? "#1f2937" : "#0f172a");

        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(planetX, planetY, planet.size, 0, Math.PI * 2);
        ctx.fill();

        // Special feature: Earth's Orbiting Moon (Chandra)
        if (planet.hasMoon) {
          const moonOrbitR = planet.size * 2.6;
          const moonAngle = now * 0.003;
          const moonX = planetX + moonOrbitR * Math.cos(moonAngle);
          const moonY = planetY + (moonOrbitR * 0.6) * Math.sin(moonAngle);

          // Moon glow
          ctx.fillStyle = isLight ? "rgba(148, 163, 184, 0.4)" : "rgba(255, 255, 255, 0.5)";
          ctx.beginPath();
          ctx.arc(moonX, moonY, 1.8, 0, Math.PI * 2);
          ctx.fill();

          // Moon orbit path (faint)
          ctx.beginPath();
          ctx.ellipse(planetX, planetY, moonOrbitR, moonOrbitR * 0.6, 0, 0, Math.PI * 2);
          ctx.strokeStyle = isLight ? "rgba(100, 116, 139, 0.15)" : "rgba(255, 255, 255, 0.15)";
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }

        // Subtle Planet Symbol / Sanskrit Glyph
        ctx.fillStyle = isLight ? "rgba(74, 54, 38, 0.65)" : "rgba(245, 233, 220, 0.65)";
        ctx.font = "600 9px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(planet.symbol, planetX, planetY - planet.size - 7);
      });

      if (!prefersReducedMotion) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove);
    resize();
    render(performance.now());

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
