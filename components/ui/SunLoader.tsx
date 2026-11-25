"use client";

import { useEffect, useId, useState, type RefObject } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { amatic } from "@/lib/fonts";

/** Sun drawing, in a 200×200 box: a disc ringed by triangular rays. */
const C = 100;
const DISC = 38;
const RAYS = 12;
/** Rays start just clear of the disc and point out to here. */
const RAY_FROM = 48;
const RAY_TO = 82;
/** Half the angle each ray's base spans. */
const RAY_HALF = Math.PI / RAYS / 1.6;

const at = (angle: number, r: number) =>
  `${(C + Math.cos(angle) * r).toFixed(2)},${(C + Math.sin(angle) * r).toFixed(2)}`;
const RAY_POINTS = Array.from({ length: RAYS }, (_, i) => {
  const a = (i / RAYS) * Math.PI * 2 - Math.PI / 2;
  return [at(a - RAY_HALF, RAY_FROM), at(a, RAY_TO), at(a + RAY_HALF, RAY_FROM)].join(" ");
});
/** Vertical extent the fill rises through (bottom ray tip to top ray tip). */
const FILL_BOTTOM = C + RAY_TO;
const FILL_TOP = C - RAY_TO;

/**
 * three.js reports loading per file, and the model is one file, so real progress jumps 0 → 100.
 * Meanwhile the fill creeps up on its own, easing towards CREEP_MAX with this time constant (ms).
 */
const CREEP_MAX = 90;
const CREEP_MS = 3500;
/**
 * When this round of loading started. Shared by every SunLoader on screen at once, so the loader
 * shown while the 3D code downloads hands over to the scene's own one without the fill dropping.
 */
let startedAt: number | null = null;
/** Start a new round of loading: call when the 3D view is opened. */
export const restartSunLoader = () => {
  startedAt = Date.now();
};

const CREAM = "#f6dcc8";
const SUN = "#ffc95c";
/** Coloured-pencil hatching laid over the gold fill. */
const HATCH = "#e8962a";
/** A loader opened within this long of the round starting draws its outline in; later ones
 * (the hand-over from the code download to the scene) appear already drawn. */
const DRAW_IN_WINDOW_MS = 400;

/** The sun's shapes, bare (a clipPath can't hold a group), as the clip for the rising fill. */
const sunShapes = () => [
  <circle key="disc" cx={C} cy={C} r={DISC} />,
  ...RAY_POINTS.map((points) => <polygon key={points} points={points} />),
];

/**
 * The outline as pencil strokes: each shape traced on (disc first, then the rays round in turn)
 * when `drawIn`, otherwise shown already drawn. `delay` offsets the whole pass, for going over it twice.
 */
const pencilShapes = (drawIn: boolean, delay: number) => {
  const draw = (i: number) =>
    drawIn
      ? {
          // Hidden until its turn: a round cap on a zero-length stroke would still show as a dot.
          initial: { pathLength: 0, opacity: 0 },
          animate: { pathLength: 1, opacity: 1 },
          transition: {
            duration: i === 0 ? 0.7 : 0.25,
            delay: delay + (i === 0 ? 0 : 0.5 + i * 0.07),
            ease: "easeInOut" as const,
            opacity: { duration: 0.01, delay: delay + (i === 0 ? 0 : 0.5 + i * 0.07) },
          },
        }
      : { initial: false as const };
  return [
    <motion.circle key="disc" cx={C} cy={C} r={DISC} {...draw(0)} />,
    ...RAY_POINTS.map((points, i) => (
      <motion.polygon key={points} points={points} {...draw(i + 1)} />
    )),
  ];
};

/**
 * Pencil filter: a gentle hand wobble (low-frequency displacement) and graphite grain (fine noise
 * eating into the stroke's opacity, so it breaks up like pencil on paper).
 */
const PencilFilter = ({ id, seed, wobble }: { id: string; seed: number; wobble: number }) => (
  <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence
      type="fractalNoise"
      baseFrequency="0.035"
      numOctaves={2}
      seed={seed}
      result="wobble"
    />
    <feDisplacementMap
      in="SourceGraphic"
      in2="wobble"
      scale={wobble}
      xChannelSelector="R"
      yChannelSelector="G"
      result="moved"
    />
    <feTurbulence
      type="fractalNoise"
      baseFrequency="1.1"
      numOctaves={1}
      seed={seed + 7}
      result="grain"
    />
    <feColorMatrix
      in="grain"
      type="matrix"
      values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.6 0 0 0 2.1"
      result="tooth"
    />
    <feComposite in="moved" in2="tooth" operator="in" />
  </filter>
);

/**
 * Loading screen for the 3D view: a sun sketched in pencil that fills with gold from the bottom,
 * breathing gently, with "Loading" and the percentage below it. The fill follows `progress`
 * (0–100) but creeps up on its own meanwhile, and rises to the top once `done`; `onFilled` fires
 * when it gets there.
 */
const SunLoader = ({
  progress = 0,
  done = false,
  onFilled,
  sunRef,
  className,
}: {
  progress?: number;
  done?: boolean;
  onFilled?: () => void;
  /** The sun drawing, e.g. for a reveal to open from its centre. */
  sunRef?: RefObject<SVGSVGElement | null>;
  /** Give it a background unless something behind it (a PortalReveal) provides one. */
  className?: string;
}) => {
  const id = useId();
  const clip = `${id}-clip`;
  const hatch = `${id}-hatch`;
  const reduceMotion = useReducedMotion();
  const [now, setNow] = useState(() => {
    startedAt ??= Date.now();
    return Date.now();
  });
  const [drawIn] = useState(
    () => !reduceMotion && Date.now() - (startedAt ?? 0) < DRAW_IN_WINDOW_MS,
  );
  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setNow(Date.now()), 150);
    return () => clearInterval(id);
  }, [done]);
  const creep = CREEP_MAX * (1 - Math.exp(-(now - (startedAt ?? now)) / CREEP_MS));
  const level = done ? 1 : Math.min(Math.max(progress, creep, 0), 100) / 100;
  const fillY = FILL_BOTTOM - level * (FILL_BOTTOM - FILL_TOP);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-col items-center justify-center gap-3", className)}
    >
      <motion.svg
        ref={sunRef}
        viewBox="0 0 200 200"
        className="size-36 sm:size-44"
        aria-hidden
        // A slow breath; spinning would tip the rising fill sideways.
        animate={reduceMotion ? undefined : { scale: [1, 1.05, 1] }}
        transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity }}
      >
        <defs>
          <clipPath id={clip}>{sunShapes()}</clipPath>
          <pattern
            id={hatch}
            width={4}
            height={4}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(38)"
          >
            <line x1={0} y1={0} x2={0} y2={4} stroke={HATCH} strokeWidth={1.3} opacity={0.75} />
          </pattern>
          <PencilFilter id={`${id}-pencil`} seed={3} wobble={3.2} />
          <PencilFilter id={`${id}-pencil-light`} seed={11} wobble={4.5} />
          <PencilFilter id={`${id}-pencil-fill`} seed={19} wobble={2} />
        </defs>
        {/* Gold rising from the bottom, cut to the sun's shape, coloured in with pencil hatching. */}
        <motion.g
          clipPath={`url(#${clip})`}
          // When the outline is being drawn in, colour in only once it is there.
          initial={drawIn ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: drawIn ? 1.4 : 0 }}
        >
          <motion.g
            filter={`url(#${id}-pencil-fill)`}
            // Start where the fill already is (a loader before this one may have got it going).
            initial={false}
            animate={{ y: fillY }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() => level >= 1 && onFilled?.()}
          >
            <rect x={0} y={0} width={200} height={200} fill={SUN} opacity={0.92} />
            <rect x={0} y={0} width={200} height={200} fill={`url(#${hatch})`} />
          </motion.g>
        </motion.g>
        {/* Outline in pencil: a firm pass, then a lighter, looser one over it, as when sketching. */}
        <g
          fill="none"
          stroke={CREAM}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#${id}-pencil)`}
        >
          {pencilShapes(drawIn, 0)}
        </g>
        <g
          fill="none"
          stroke={CREAM}
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.6}
          transform="translate(0.8 -0.6)"
          filter={`url(#${id}-pencil-light)`}
        >
          {pencilShapes(drawIn, 0.35)}
        </g>
      </motion.svg>
      <p className={cn(amatic.className, "text-3xl tracking-wide text-[#f6dcc8] sm:text-4xl")}>
        Loading <span className="tabular-nums">{Math.round(level * 100)}%</span>
      </p>
    </div>
  );
};

export default SunLoader;
