"use client";

import { motion, useReducedMotion } from "motion/react";

export function HeroCopyMotion({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function HeroVisualFrame({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <figure className="relative mx-auto max-w-[560px] lg:ml-auto lg:mr-0">{children}</figure>;
  }

  return (
    <motion.figure
      initial={{ opacity: 0, scale: 0.96, y: 18 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.65, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -5 }}
      className="relative mx-auto max-w-[560px] lg:ml-auto lg:mr-0"
    >
      {children}
    </motion.figure>
  );
}
