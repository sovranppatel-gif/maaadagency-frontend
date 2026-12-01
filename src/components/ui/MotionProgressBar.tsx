"use client";

import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";

/** Thin crimson scroll-progress bar pinned at the very top edge of the site. */
export function MotionProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 28, restDelta: 0.001 });
  const reduced = useReducedMotion();

  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[65] h-[3px] origin-left bg-gradient-to-r from-brand-red via-[#ff4b52] to-brand-red"
      style={{ scaleX }}
    />
  );
}
