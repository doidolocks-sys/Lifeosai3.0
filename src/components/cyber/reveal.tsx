"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

interface RevealProps {
  children: React.ReactNode;
  /** Delay in ms before the reveal animation starts (after entering viewport). */
  delay?: number;
  /** Direction the element animates from. Default: "up". */
  direction?: "up" | "down" | "left" | "right" | "none";
  /** Distance to travel during reveal (px). Default: 16. */
  distance?: number;
  /** Duration of the animation in seconds. Default: 0.5. */
  duration?: number;
  /** Only animate once (default true). */
  once?: boolean;
  /** Threshold for IntersectionObserver (0-1). Default: 0.15. */
  threshold?: number;
  /** Optional className for the wrapper. */
  className?: string;
}

/**
 * Reveal — scroll-triggered fade-in animation wrapper.
 *
 * Uses IntersectionObserver to detect when the element enters the viewport,
 * then animates it in with framer-motion. Respects prefers-reduced-motion
 * (instantly shows content if user has reduced motion enabled).
 *
 * Implementation note: the prefers-reduced-motion check is done during render
 * (not in an effect) so we can compute the initial state without calling
 * setState in an effect.
 *
 * Usage:
 *   <Reveal delay={100} direction="up">
 *     <Card>...</Card>
 *   </Reveal>
 */
export function Reveal({
  children,
  delay = 0,
  direction = "up",
  distance = 16,
  duration = 0.5,
  once = true,
  threshold = 0.15,
  className,
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  // Compute reduced-motion preference ONCE during initial render (client-only).
  // SSR-safe: returns false on server, real value on client. Combined with
  // suppressHydrationWarning on the motion.div, this avoids hydration warnings.
  const [reducedMotion] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  const [visible, setVisible] = useState<boolean>(reducedMotion);

  useEffect(() => {
    // If reduced motion is preferred, content is already visible — skip observer.
    if (reducedMotion) return;

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            if (once) observer.unobserve(entry.target);
          } else if (!once) {
            setVisible(false);
          }
        });
      },
      { threshold, rootMargin: "0px 0px -50px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [once, threshold, reducedMotion]);

  const initial: Record<string, number> = { opacity: 0 };
  if (direction === "up") initial.y = distance;
  if (direction === "down") initial.y = -distance;
  if (direction === "left") initial.x = distance;
  if (direction === "right") initial.x = -distance;

  return (
    <motion.div
      ref={ref}
      suppressHydrationWarning
      initial={initial}
      animate={visible ? { opacity: 1, x: 0, y: 0 } : initial}
      transition={{
        duration,
        delay: delay / 1000,
        ease: [0.22, 1, 0.36, 1], // cubic-bezier for smooth ease-out
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
