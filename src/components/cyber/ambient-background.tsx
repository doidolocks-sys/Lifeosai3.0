"use client";

import { useEffect, useRef } from "react";
import { useSettingsStore } from "@/store/settings";

/**
 * AmbientBackground — global cyberpunk atmosphere.
 * Renders a fixed, pointer-events-none overlay behind all content with:
 *   1. Animated gradient mesh (slow-moving cyan/magenta/purple blobs)
 *   2. Subtle particle field (canvas with floating neon dots)
 *   3. Static grid + scanline overlay
 *
 * The component is rendered ONCE at the root (layout.tsx) so it persists
 * across all module navigations. Reduced-motion users get a static gradient.
 *
 * Settings store integration:
 *   - scanlinesOn (user toggle in Settings modal): hides the CRT scanline layer
 *   - reduceMotion (user toggle in Settings modal): same as prefers-reduced-motion
 */
export function AmbientBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scanlinesOn = useSettingsStore((s) => s.scanlinesOn);
  const reduceMotionSetting = useSettingsStore((s) => s.reduceMotion);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prefersReduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      reduceMotionSetting;
    if (prefersReduced) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      color: string;
      alpha: number;
      twinkle: number;
    }
    let particles: Particle[] = [];

    const COLORS = [
      "34, 229, 255", // cyan
      "255, 45, 149", // magenta
      "177, 77, 255", // purple
      "43, 255, 136", // green
      "255, 182, 39", // amber
    ];

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // density scales with viewport area, capped for perf
      const count = Math.min(50, Math.floor((w * h) / 32000));
      particles = Array.from({ length: count }).map(() => {
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.15,
          vy: (Math.random() - 0.5) * 0.15,
          r: 0.8 + Math.random() * 1.4,
          color,
          alpha: 0.2 + Math.random() * 0.4,
          twinkle: Math.random() * Math.PI * 2,
        };
      });
    }

    function tick() {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.twinkle += 0.02;
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;
        const flicker = 0.5 + 0.5 * Math.sin(p.twinkle);
        const a = p.alpha * flicker;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.color}, ${a})`;
        ctx.shadowColor = `rgba(${p.color}, ${a * 0.8})`;
        ctx.shadowBlur = 6;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    }

    resize();
    tick();
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [reduceMotionSetting]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Base gradient wash */}
      <div className="absolute inset-0 bg-[#070714]" />

      {/* Animated gradient mesh — 3 slow-moving color blobs */}
      <div className="absolute inset-0 opacity-50">
        <div
          className="absolute -left-32 -top-32 h-[55vw] w-[55vw] rounded-full blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, rgba(34,229,255,0.18), transparent 60%)",
            animation: "meshFloat1 28s ease-in-out infinite",
          }}
        />
        <div
          className="absolute -right-40 top-1/4 h-[50vw] w-[50vw] rounded-full blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, rgba(255,45,149,0.15), transparent 60%)",
            animation: "meshFloat2 32s ease-in-out infinite",
          }}
        />
        <div
          className="absolute -bottom-40 left-1/3 h-[45vw] w-[45vw] rounded-full blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, rgba(177,77,255,0.16), transparent 60%)",
            animation: "meshFloat3 36s ease-in-out infinite",
          }}
        />
      </div>

      {/* Static tech grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(34,229,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(34,229,255,0.5) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Particle canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 opacity-70" />

      {/* CRT scanlines — toggleable via Settings store */}
      {scanlinesOn && (
        <div
          className="absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(0deg, rgba(255,255,255,0.4) 0px, rgba(255,255,255,0.4) 1px, transparent 1px, transparent 3px)",
          }}
        />
      )}

      {/* Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.5) 100%)",
        }}
      />

      <style>{`
        @keyframes meshFloat1 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(8vw, 6vh) scale(1.1); }
          66% { transform: translate(-4vw, 8vh) scale(0.95); }
        }
        @keyframes meshFloat2 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(-6vw, -4vh) scale(1.08); }
          66% { transform: translate(5vw, -7vh) scale(0.92); }
        }
        @keyframes meshFloat3 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(4vw, -8vh) scale(1.05); }
          66% { transform: translate(-7vw, 4vh) scale(0.95); }
        }
      `}</style>
    </div>
  );
}
