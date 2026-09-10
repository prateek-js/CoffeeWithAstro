"use client";

import { useEffect, useRef } from "react";

export function CosmicCanvasBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = 0;
    let height = 0;
    
    // Star properties
    const stars: { x: number; y: number; z: number; size: number; alpha: number }[] = [];
    const numStars = 400;
    
    // Nebulas
    const nebulas: { x: number; y: number; radius: number; color: string; vx: number; vy: number }[] = [];

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      initStars();
      initNebulas();
    };

    const getThemeColors = () => {
      // Extract CSS variables from body (handled by ThemeProvider)
      const styles = getComputedStyle(document.body);
      const primary = styles.getPropertyValue("--primary").trim();
      const accent = styles.getPropertyValue("--accent").trim();
      return {
        primary: primary || "#d97706",
        accent: accent || "#f59e0b",
      };
    };

    const initStars = () => {
      stars.length = 0;
      for (let i = 0; i < numStars; i++) {
        stars.push({
          x: Math.random() * width - width / 2,
          y: Math.random() * height - height / 2,
          z: Math.random() * 2000,
          size: Math.random() * 1.5 + 0.5,
          alpha: Math.random(),
        });
      }
    };

    const initNebulas = () => {
      nebulas.length = 0;
      const colors = getThemeColors();
      
      nebulas.push({
        x: width * 0.3,
        y: height * 0.3,
        radius: Math.min(width, height) * 0.6,
        color: colors.primary,
        vx: 0.1,
        vy: -0.05,
      });
      
      nebulas.push({
        x: width * 0.7,
        y: height * 0.7,
        radius: Math.min(width, height) * 0.7,
        color: colors.accent,
        vx: -0.08,
        vy: 0.1,
      });
    };

    const render = () => {
      // Clear with slight trailing effect for motion blur
      ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
      ctx.fillRect(0, 0, width, height);

      // Draw Nebulas (very soft)
      nebulas.forEach((n) => {
        // Slowly drift nebulas
        n.x += n.vx;
        n.y += n.vy;
        
        // Bounce off invisible boundaries loosely
        if (n.x < -n.radius || n.x > width + n.radius) n.vx *= -1;
        if (n.y < -n.radius || n.y > height + n.radius) n.vy *= -1;

        const gradient = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.radius);
        gradient.addColorStop(0, `color-mix(in srgb, ${n.color} 8%, transparent)`);
        gradient.addColorStop(1, "transparent");
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      // Draw Stars (warp speed effect)
      const centerX = width / 2;
      const centerY = height / 2;

      stars.forEach((star) => {
        // Move stars closer (z decreases)
        star.z -= 1.5;
        if (star.z <= 0) {
          star.x = Math.random() * width - width / 2;
          star.y = Math.random() * height - height / 2;
          star.z = 2000;
        }

        // Perspective projection
        const k = 128.0 / star.z;
        const px = star.x * k + centerX;
        const py = star.y * k + centerY;

        // Scale size based on depth
        const pSize = star.size * k * 2;

        if (px >= 0 && px <= width && py >= 0 && py <= height) {
          // Twinkle
          star.alpha += (Math.random() - 0.5) * 0.1;
          star.alpha = Math.max(0.1, Math.min(1, star.alpha));

          ctx.fillStyle = `rgba(255, 255, 255, ${star.alpha})`;
          ctx.beginPath();
          ctx.arc(px, py, pSize, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      animationFrameId = requestAnimationFrame(render);
    };

    window.addEventListener("resize", resize);
    
    // Slight delay to ensure CSS variables are applied by ThemeProvider
    setTimeout(() => {
      resize();
      render();
    }, 50);

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
