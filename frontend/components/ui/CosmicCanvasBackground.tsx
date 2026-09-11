"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "@/lib/theme-provider";

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  colorType: "white" | "gold" | "crema";
}

interface Nebula {
  x: number;
  y: number;
  radius: number;
  color: string;
  vx: number;
  vy: number;
}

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

    const isLight = theme === "latte-light";

    // Star properties
    const stars: Star[] = [];
    const numStars = isLight ? 180 : 320;

    // Nebulas
    const nebulas: Nebula[] = [];

    const getThemeColors = () => {
      const styles = getComputedStyle(document.documentElement);
      const primary = styles.getPropertyValue("--primary").trim();
      const accent = styles.getPropertyValue("--accent").trim();
      return {
        primary: primary || (isLight ? "#b85d19" : "#e58e26"),
        accent: accent || (isLight ? "#d97706" : "#f59e0b"),
        bgRgb: isLight ? "250, 246, 240" : "21, 13, 9",
      };
    };

    const initStars = () => {
      stars.length = 0;
      for (let i = 0; i < numStars; i++) {
        const rand = Math.random();
        stars.push({
          x: Math.random() * width - width / 2,
          y: Math.random() * height - height / 2,
          z: Math.random() * 2000,
          size: Math.random() * 1.6 + 0.4,
          alpha: Math.random() * 0.7 + 0.3,
          colorType: rand > 0.6 ? "gold" : rand > 0.3 ? "crema" : "white",
        });
      }
    };

    const initNebulas = () => {
      nebulas.length = 0;
      const colors = getThemeColors();

      nebulas.push({
        x: width * 0.25,
        y: height * 0.35,
        radius: Math.min(width, height) * 0.55,
        color: colors.primary,
        vx: 0.08,
        vy: -0.04,
      });

      nebulas.push({
        x: width * 0.75,
        y: height * 0.65,
        radius: Math.min(width, height) * 0.65,
        color: colors.accent,
        vx: -0.06,
        vy: 0.07,
      });
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      initStars();
      initNebulas();
    };

    const render = () => {
      const { bgRgb } = getThemeColors();

      if (isLight) {
        // In light mode, clear with transparent wash so light backgrounds stay bright and creamy
        ctx.fillStyle = `rgba(${bgRgb}, 0.35)`;
        ctx.fillRect(0, 0, width, height);
      } else {
        // Deep espresso galaxy space in dark mode
        ctx.fillStyle = `rgba(${bgRgb}, 0.22)`;
        ctx.fillRect(0, 0, width, height);
      }

      // Draw Nebulas (soft cosmic latte & stellar glow)
      nebulas.forEach((n) => {
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < -n.radius || n.x > width + n.radius) n.vx *= -1;
        if (n.y < -n.radius || n.y > height + n.radius) n.vy *= -1;

        const gradient = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.radius);
        const opacity = isLight ? "4%" : "9%";
        gradient.addColorStop(0, `color-mix(in srgb, ${n.color} ${opacity}, transparent)`);
        gradient.addColorStop(1, "transparent");

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      // Draw Stars and Cosmic Stardust
      const centerX = width / 2;
      const centerY = height / 2;

      stars.forEach((star) => {
        star.z -= 0.8;
        if (star.z <= 0) {
          star.x = Math.random() * width - width / 2;
          star.y = Math.random() * height - height / 2;
          star.z = 2000;
        }

        const k = 140.0 / star.z;
        const px = star.x * k + centerX;
        const py = star.y * k + centerY;
        const pSize = Math.min(star.size * k * 1.5, 3.5);

        if (px >= 0 && px <= width && py >= 0 && py <= height) {
          star.alpha += (Math.random() - 0.5) * 0.04;
          star.alpha = Math.max(0.15, Math.min(0.9, star.alpha));

          if (isLight) {
            // Golden and roasted caramel stardust for light theme
            if (star.colorType === "gold") {
              ctx.fillStyle = `rgba(217, 119, 6, ${star.alpha * 0.75})`;
            } else if (star.colorType === "crema") {
              ctx.fillStyle = `rgba(184, 93, 25, ${star.alpha * 0.6})`;
            } else {
              ctx.fillStyle = `rgba(120, 80, 50, ${star.alpha * 0.4})`;
            }
          } else {
            // Radiant starlight and golden embers for dark theme
            if (star.colorType === "gold") {
              ctx.fillStyle = `rgba(245, 158, 11, ${star.alpha})`;
            } else if (star.colorType === "crema") {
              ctx.fillStyle = `rgba(255, 235, 210, ${star.alpha})`;
            } else {
              ctx.fillStyle = `rgba(255, 255, 255, ${star.alpha})`;
            }
          }

          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.6, pSize), 0, Math.PI * 2);
          ctx.fill();
        }
      });

      animationFrameId = requestAnimationFrame(render);
    };

    window.addEventListener("resize", resize);
    resize();
    render();

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationFrameId);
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
