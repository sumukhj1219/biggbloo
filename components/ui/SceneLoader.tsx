"use client";

import { useRef, useState } from "react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useMotionValueEvent,
  usePresence,
  usePresenceData,
  useReducedMotion,
  useTransform,
  type Variants,
} from "motion/react";
import { cn } from "@/lib/utils";
import { amatic } from "@/lib/fonts";

// Waits a beat before appearing, so reopening with everything already cached doesn't flash it.
const APPEAR_DELAY = 0.2;
const CUBES = 10;
const EASE = [0.22, 1, 0.36, 1] as const;

// Downloading only gets this far: the scene still has to compile, and nothing reports on that.
const DOWNLOADED = 90;
const WAITING_MAX = 98;
const FINISH_TIME = 0.35; // seconds to run up to 100 once the scene is ready

const overlay: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { delay: APPEAR_DELAY, duration: 0.3 } },
  gone: { opacity: 0, transition: { delay: 0.1, duration: 0.3, ease: EASE } },
};

const OUTLINE = "M10 1 19 6V16L10 21 1 16V6Z";

// The faint shades are strong because the 3D view's filter crushes anything below about 40% to black.
const Cube = ({ filled, next, calm }: { filled: boolean; next: boolean; calm: boolean }) => (
  <svg viewBox="0 0 20 22" className="w-4 overflow-visible sm:w-5" fill="currentColor">
    <motion.path
      d={`${OUTLINE}M1 6l9 5 9-5M10 11v10`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinejoin="round"
      initial={false}
      animate={{ opacity: next && !calm ? [0.5, 0.85, 0.5] : 0.5 }}
      transition={next && !calm ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
    />
    <motion.g
      initial={false}
      animate={filled ? { y: 0, opacity: 1 } : { y: calm ? 0 : -14, opacity: 0 }}
      transition={calm ? { duration: 0 } : { y: { type: "spring", stiffness: 420, damping: 22 }, opacity: { duration: 0.12 } }}
    >
      <path d={OUTLINE} className="fill-black" />
      <path d="M10 1 19 6 10 11 1 6Z" />
      <path d="M1 6 10 11V21L1 16Z" opacity=".56" />
      <path d="M19 6 10 11V21L19 16Z" opacity=".76" />
    </motion.g>
  </svg>
);

/** Takes its colour from `className`. Needs an AnimatePresence whose `custom` says whether the scene is ready. */
const SceneLoader = ({ progress, className }: { progress: number; className?: string }) => {
  const calm = useReducedMotion() ?? false;
  const [present, remove] = usePresence();
  // True when leaving because the scene is ready, false when the view was closed early.
  const loaded = usePresenceData() === true;
  const value = useMotionValue(0);
  const finishFrom = useRef<number | null>(null);
  const [filled, setFilled] = useState(0);
  // Waits for the count itself, not a delay: the scene's first render freezes the page, and a timed fade would
  // run out during that, before 100 was ever seen.
  const leaving = !present && (!loaded || filled === CUBES);
  const label = useTransform(value, (v) => `${Math.floor(v)}%`);

  // The real figure jumps one file at a time and can fall back when more files queue up,
  // so this chases it, creeps on between jumps, and never goes backwards.
  useAnimationFrame((_, delta) => {
    const dt = Math.min(delta, 100) / 1000;
    const now = value.get();
    if (loaded) {
      finishFrom.current ??= now;
      value.set(Math.min(100, now + ((100 - finishFrom.current) * dt) / FINISH_TIME));
      return;
    }
    const behind = Math.max(0, (progress / 100) * DOWNLOADED - now);
    value.set(now + behind * (1 - Math.exp(-5 * dt)) + Math.max(0, WAITING_MAX - now) * 0.05 * dt);
  });
  useMotionValueEvent(value, "change", (v) => setFilled(Math.floor((v / 100) * CUBES + 1e-6)));

  return (
    <motion.div
      role="progressbar"
      aria-label="Loading 3D view"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={(filled / CUBES) * 100}
      variants={overlay}
      initial="hidden"
      animate={leaving ? "gone" : "shown"}
      onAnimationComplete={(name) => name === "gone" && remove?.()}
      className={cn(
        amatic.className,
        "pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4",
        className,
      )}
    >
      <div aria-hidden="true" className="flex gap-1.5">
        {Array.from({ length: CUBES }, (_, i) => (
          <Cube key={i} filled={i < filled} next={i === filled} calm={calm} />
        ))}
      </div>
      <motion.span aria-hidden="true" className="text-3xl tabular-nums">{label}</motion.span>
    </motion.div>
  );
};

export default SceneLoader;
