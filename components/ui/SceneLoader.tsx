"use client";

import { motion, useSpring, useTransform } from "motion/react";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { amatic } from "@/lib/fonts";

// Waits a beat before appearing, so reopening with everything already cached doesn't flash it.
const APPEAR_DELAY = 0.2;

const SceneLoader = ({ progress }: { progress: number }) => {
  // The loaders report in jumps (one file at a time), so ease the bar and number between them.
  const eased = useSpring(0, { stiffness: 120, damping: 24 });
  useEffect(() => eased.set(progress), [eased, progress]);
  const width = useTransform(eased, (p) => `${p}%`);
  const label = useTransform(eased, (p) => `${Math.round(p)}%`);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Loading 3D view"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { delay: APPEAR_DELAY, duration: 0.3 } }}
      exit={{ opacity: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } }}
      className={cn(
        amatic.className,
        "pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted-foreground",
      )}
    >
      <motion.span
        className="text-3xl sm:text-4xl"
        animate={{ opacity: [0.55, 1, 0.55] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      >
        Loading
      </motion.span>
      <div className="h-1.5 w-40 overflow-hidden rounded-full bg-foreground/10 sm:w-52">
        <motion.div className="h-full rounded-full bg-foreground/50" style={{ width }} />
      </div>
      <motion.span className="text-xl tabular-nums">{label}</motion.span>
    </motion.div>
  );
};

export default SceneLoader;
