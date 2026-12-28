"use client";

import { useRef, useState, type ReactNode } from "react";
import { motion, useInView, useMotionValue, useReducedMotion, useTransform, type MotionValue, type TargetAndTransition } from "motion/react";
import { SITE } from "@/lib/site";

// A street signpost whose boards are the social links. The boards are real CSS 3D
// slabs hung on one vertical axis and seen from below, so turning one about the
// post gives the slant of a sign overhead. The post and joints are drawn for the
// same eye. Light comes from the upper right, so shadows fall to the lower left.

const BOARD = { width: 268, height: 80, gap: 20, depth: 9 };
const STAGE_WIDTH = 300;
const POST_X = 148;
const POST_BELOW = 150;
const PITCH = BOARD.height + BOARD.gap;
const BOARDS_HEIGHT = 3 * PITCH - BOARD.gap;
const STAGE_HEIGHT = BOARDS_HEIGHT + POST_BELOW;
const LEAN = 2.5; // degrees the whole sign leans, as posts do

// The camera: how far away the eye is, and how far down the stage.
const EYE = { distance: 850, y: STAGE_HEIGHT * 1.25 };
// How round a level circle of radius `r` looks at height `y`: flatter nearer eye level.
const roundness = (r: number, y: number) => (r * (EYE.y - y)) / EYE.distance;
// The on-screen slant, in degrees, of a board turned by `angle` at height `y`.
const slant = (angle: number, y: number) => {
  const turn = (Math.max(-50, Math.min(50, angle)) * Math.PI) / 180;
  return (Math.atan((Math.tan(turn) * (EYE.y - y)) / EYE.distance) * 180) / Math.PI;
};

const EASE = [0.22, 1, 0.36, 1] as const;
// Loose enough that a board swings past its mark and settles, like one on a bolt.
const SWING = { type: "spring", stiffness: 90, damping: 9, mass: 1 } as const;

type Letter = { hidden: TargetAndTransition; hover: TargetAndTransition };

type Sign = {
  label: string;
  href: string;
  angle: number; // rest angle about the post; positive turns the right end away
  hang: number; // where along the board the post holds it, 0 to 1
  paint: string;
  letter: (i: number) => Letter;
};

const SIGNS: Sign[] = [
  {
    label: "X",
    href: SITE.x.url,
    angle: 21,
    hang: 0.5,
    paint: "radial-gradient(150px 90px at 78% 40%, #7aa0ff, transparent), linear-gradient(97deg, #2a64ec, #3d75f7 45%, #5b8cff)",
    // Spins in like a propeller. Half a turn leaves an X looking the same.
    letter: () => ({ hidden: { rotate: -270, scale: 0.4 }, hover: { rotate: [-360, 0], scale: [1, 1.35, 1] } }),
  },
  {
    label: "LinkedIn",
    href: SITE.linkedin,
    angle: -23,
    hang: 0.44,
    paint: "linear-gradient(180deg, transparent 55%, rgb(20 84 214 / .35)), linear-gradient(97deg, #0442b2, #013aa6 45%, #0b49c2)",
    // Letters link up from above and below in turn.
    letter: (i) => {
      const dir = i % 2 ? 1 : -1;
      return { hidden: { y: dir * 30 }, hover: { y: [0, dir * 9, 0] } };
    },
  },
  {
    label: "GitHub",
    href: SITE.github,
    angle: 13,
    hang: 0.55,
    paint: "radial-gradient(130px 70px at 76% 22%, #3f79fb, transparent), linear-gradient(172deg, #2261ee, #1257ea 60%, #0349d6)",
    // Each letter flips over like a split-flap display.
    letter: () => ({ hidden: { rotateX: -100, y: -8 }, hover: { rotateX: [-360, 0] } }),
  },
];

const Chevron = ({ size = 16, opacity = 1 }: { size?: number; opacity?: number }) => (
  <svg viewBox="0 0 10 16" height={size} width={(size * 10) / 16} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" opacity={opacity} className="shrink-0">
    <path d="m2 2 6 6-6 6" />
  </svg>
);

// Solid chevrons as tall as the board, the leading one brightest: they wipe across
// it like the markers on a sharp bend, and leave the lettering behind them.
const SWEEP = { pitch: 40, count: 4, width: 4 * 40 + 50 };
const Sweep = () => (
  <svg width={SWEEP.width} height={BOARD.height} fill="#fff" className="block">
    {[0.14, 0.32, 0.62, 1].map((opacity, i) => (
      <path key={i} d="M0 0h26l24 40-24 40H0l24-40Z" transform={`translate(${i * SWEEP.pitch} 0)`} opacity={opacity} />
    ))}
  </svg>
);

const BAR = { width: 74, height: 17, depth: 9 };

const Screw = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <circle r="5" fill="url(#signpost-sink)" />
    <circle cx=".5" cy="-.4" r="3.4" fill="url(#signpost-screw)" />
    <circle cx=".5" cy="-.4" r="1.35" fill="#232224" />
  </g>
);

// The metal is one flat vector drawing rather than CSS 3D: at this size the edges
// of separate 3D layers come out jagged. This does the camera's work for it.
const project = (angle: number, y: number) => {
  const turn = (Math.max(-89, Math.min(89, angle)) * Math.PI) / 180;
  const steep = (EYE.y - y) / EYE.distance;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  // How far the bar's front stands off the board, on screen.
  const lift = { x: BAR.depth * sin, y: -BAR.depth * cos * steep };
  const corner = (side: 1 | -1, end: 1 | -1, front: boolean) => {
    const x = (side * BAR.width * cos) / 2 + (front ? lift.x : 0);
    const yy = (side * BAR.width * sin * steep) / 2 + (end * BAR.height) / 2 + (front ? lift.y : 0);
    return `${x.toFixed(2)} ${yy.toFixed(2)}`;
  };
  return { cos, sin, steep, lift, corner };
};

// A machined bar bolted across a board's edge, centred on the post at height `y`.
const Bar = ({ angle, y, children }: { angle: MotionValue<number>; y: number; children?: ReactNode }) => {
  const face = useTransform(angle, (a) => {
    const { cos, sin, steep, lift } = project(a, y);
    return `matrix(${cos.toFixed(4)}, ${(sin * steep).toFixed(4)}, 0, 1, ${lift.x.toFixed(2)}, ${lift.y.toFixed(2)})`;
  });
  const underside = useTransform(angle, (a) => {
    const { corner } = project(a, y);
    return `M${corner(-1, 1, false)}L${corner(1, 1, false)}L${corner(1, 1, true)}L${corner(-1, 1, true)}Z`;
  });
  // Only the end turned towards the viewer shows, and only the right one faces the light.
  const endFace = (side: 1 | -1) => (a: number) => {
    const { corner } = project(a, y);
    if (side === (a > 0 ? 1 : -1)) return "M0 0";
    return `M${corner(side, -1, false)}L${corner(side, 1, false)}L${corner(side, 1, true)}L${corner(side, -1, true)}Z`;
  };
  const left = useTransform(angle, endFace(-1));
  const right = useTransform(angle, endFace(1));
  // Edge-on, before its board has swung round, there is nothing to see yet.
  const opacity = useTransform(angle, [-84, -65, 65, 84], [0, 1, 1, 0]);
  const [w, h] = [BAR.width / 2, BAR.height / 2];

  return (
    <motion.g style={{ opacity }}>
      <g transform={`translate(0 ${y})`}>
        <motion.path d={underside} fill="url(#signpost-shade)" stroke="#1d1c1e" strokeWidth=".5" strokeLinejoin="round" />
        <motion.path d={left} fill="#24252b" stroke="#24252b" strokeWidth=".5" strokeLinejoin="round" />
        <motion.path d={right} fill="#8d8884" stroke="#8d8884" strokeWidth=".5" strokeLinejoin="round" />
        <motion.g style={{ transform: face, transformBox: "view-box", transformOrigin: "0 0" }}>
          <rect x={-w} y={-h} width={BAR.width} height={BAR.height} rx="1.5" fill="url(#signpost-bar)" />
          {/* The middle is milled lower, so the end blocks shade it. */}
          <rect x="-19" y={-h} width="38" height={BAR.height} fill="url(#signpost-milled)" />
          <path d={`M-19 ${-h}V${h}M19 ${-h}V${h}`} stroke="#4a4541" strokeOpacity=".75" />
          <path d={`M${1.2 - w} ${0.5 - h}H${w - 1.2}`} stroke="#fff" strokeOpacity=".9" />
          <Screw x={-28} />
          <Screw x={28} />
          {children}
        </motion.g>
      </g>
    </motion.g>
  );
};

// Light falling round a pipe, from one side to the other. The stops are even steps
// of angle, not of width, so tones crowd together at the edges as the surface turns
// away: that, and a single highlight off to one side, is what makes it look round.
const LIGHT_AT = 17; // degrees round to the right
const bump = (angle: number, at: number, spread: number) => Math.exp(-(((angle - at) / spread) ** 2));
const roundMetal = (shine: number) =>
  Array.from({ length: 25 }, (_, i) => {
    const angle = -90 + i * 7.5;
    const facing = Math.max(0, Math.cos(((angle - LIGHT_AT) * Math.PI) / 180));
    const tone =
      0.07 +
      0.62 * facing ** 2.1 +
      shine * bump(angle, LIGHT_AT, 13) + // the lamp itself
      0.17 * bump(angle, -62, 10) +
      0.1 * bump(angle, 66, 9) - // the page, reflected faintly in both sides
      0.08 * bump(angle, 90, 9) -
      0.08 * bump(angle, -90, 8);
    const level = Math.round(255 * Math.max(0.09, Math.min(0.98, tone)));
    return {
      at: ((Math.sin((angle * Math.PI) / 180) + 1) / 2).toFixed(4),
      color: `rgb(${level} ${level} ${Math.min(255, level + 4)})`,
    };
  });
const STEEL = { pole: roundMetal(0.27), socket: roundMetal(0.29), collar: roundMetal(0.32) };

const Metals = () => (
  <svg aria-hidden="true" className="absolute size-0">
    <defs>
      {Object.entries(STEEL).map(([name, stops]) => (
        <linearGradient key={name} id={`signpost-${name}`}>
          {stops.map(({ at, color }) => (
            <stop key={at} offset={at} stopColor={color} />
          ))}
        </linearGradient>
      ))}
      <linearGradient id="signpost-bar" x1="0" y1="0" x2=".25" y2="1">
        <stop offset="0" stopColor="#fdfbfa" />
        <stop offset=".45" stopColor="#e3deda" />
        <stop offset="1" stopColor="#aaa39d" />
      </linearGradient>
      <linearGradient id="signpost-sink" x1=".1" y1=".9" x2=".9" y2=".1">
        <stop offset="0" stopColor="#0f0f11" />
        <stop offset=".55" stopColor="#4a4644" />
        <stop offset="1" stopColor="#c9c3be" />
      </linearGradient>
      <linearGradient id="signpost-screw" x1=".8" y1="0" x2=".2" y2="1">
        <stop offset="0" stopColor="#fffdfb" />
        <stop offset=".6" stopColor="#a8a29d" />
        <stop offset="1" stopColor="#5f5a57" />
      </linearGradient>
      <linearGradient id="signpost-milled">
        <stop offset="0" stopColor="#6d655f" stopOpacity=".7" />
        <stop offset=".3" stopColor="#857d76" stopOpacity=".4" />
        <stop offset="1" stopColor="#857d76" stopOpacity=".3" />
      </linearGradient>
      <linearGradient id="signpost-shade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#55504d" />
        <stop offset="1" stopColor="#1f1e20" />
      </linearGradient>
      {/* a collar turns down out of the light at its foot */}
      <linearGradient id="signpost-turn" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity=".16" />
        <stop offset=".45" stopColor="#1a1a1d" stopOpacity="0" />
        <stop offset="1" stopColor="#1a1a1d" stopOpacity=".34" />
      </linearGradient>
      <linearGradient id="signpost-lip">
        <stop offset="0" stopColor="#1b1c20" />
        <stop offset=".72" stopColor="#6d6f75" />
        <stop offset="1" stopColor="#2a2b30" />
      </linearGradient>
      {/* looking up into the open end of a collar */}
      <radialGradient id="signpost-under" cx=".5" cy=".95" r=".85">
        <stop offset="0" stopColor="#26345c" />
        <stop offset=".55" stopColor="#10162a" />
        <stop offset="1" stopColor="#05070c" />
      </radialGradient>
      <clipPath id="signpost-face">
        <rect x={-BAR.width / 2} y={-BAR.height / 2} width={BAR.width} height={BAR.height} rx="1.5" />
      </clipPath>
      <filter id="signpost-soft" x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation="2.2" />
      </filter>
      {/* galvanised steel is faintly pitted */}
      <filter id="signpost-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".55 .35" numOctaves="2" seed="4" />
        <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.6 -1.55" />
        <feComposite in2="SourceGraphic" operator="in" />
      </filter>
    </defs>
  </svg>
);

// A length of pipe from `top` to `bottom`. Seen from below, both rims arch upwards.
const pipe = (r: number, top: number, bottom: number, topRy: number, bottomRy: number) =>
  `M${-r} ${top}A${r} ${topRy} 0 0 1 ${r} ${top}V${bottom}A${r} ${bottomRy} 0 0 0 ${-r} ${bottom}Z`;
const arch = (r: number, y: number, ry: number) => `M${-r} ${y}A${r} ${ry} 0 0 1 ${r} ${y}`;

const useSkew = (angle: MotionValue<number>, y: number, amount: number) =>
  useTransform(angle, (a) => `skewY(${(slant(a, y) * amount).toFixed(2)}deg)`);

// Bars overhang their board's edge by a few pixels, towards the joint.
const HOLD = BAR.height / 2 - 4;

// Between two boards: a drum standing out from the bar above and hanging in front
// of the bar below. It sits a little askew, along the lower board.
const Joint = ({ y, above, below }: { y: number; above: MotionValue<number>; below: MotionValue<number> }) => {
  const skew = useSkew(below, y, 0.55);
  // A little shallower than the camera says, or the open end would hide the bar behind it.
  const ry = roundness(17, y) * 0.8;
  const drum = pipe(16, -13, 1, ry, ry);
  const ring = pipe(17, 0, 6, ry, ry);
  return (
    <>
      <Bar angle={above} y={y - BOARD.gap / 2 - HOLD}>
        <g clipPath="url(#signpost-face)">
          <ellipse cx="-3" cy="7" rx="18" ry="9" fill="#17161a" fillOpacity=".55" filter="url(#signpost-soft)" />
        </g>
      </Bar>
      <Bar angle={below} y={y + BOARD.gap / 2 + HOLD}>
        <g clipPath="url(#signpost-face)">
          <ellipse cx="-4" cy="-3" rx="21" ry="8" fill="#0f0f14" fillOpacity=".8" filter="url(#signpost-soft)" />
        </g>
      </Bar>
      <g transform={`translate(0 ${y})`}>
        <motion.g style={{ transform: skew, transformBox: "view-box", transformOrigin: "0 0" }}>
          <path d={drum} fill="url(#signpost-collar)" />
          <path d={drum} fill="url(#signpost-turn)" />
          <path d={arch(16, -13, ry)} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth=".8" />
          <path d={ring} fill="url(#signpost-collar)" />
          <path d={arch(17, 0, ry)} fill="none" stroke="#2b2a2c" strokeOpacity=".8" />
          <path d={arch(17, 1.1, ry)} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth=".9" />
          {/* the ring's wall, then the hollow inside it */}
          <ellipse cy="6" rx="17" ry={ry} fill="url(#signpost-lip)" />
          <ellipse cy="6.3" rx="14.8" ry={ry - 1.4} fill="url(#signpost-under)" />
        </motion.g>
      </g>
    </>
  );
};

// The foot of the sign: a socket hung from the last board, and the pole running
// down out of it towards the eye, widening as it comes.
const Pole = ({ above }: { above: MotionValue<number> }) => {
  const skew = useSkew(above, BOARDS_HEIGHT, 0.6);
  const ry = roundness(18, BOARDS_HEIGHT + 30) * 1.25;
  const end = POST_BELOW + 30;
  const pole = `M-14 24H14L16.5 ${end}H-16.5Z`;
  return (
    <g transform={`translate(0 ${BOARDS_HEIGHT})`}>
      <clipPath id="signpost-pole-shape">
        <path d={pole} />
      </clipPath>
      <ellipse cy="30" rx="18" ry={ry} fill="#0c0d11" />
      <path d={pole} fill="url(#signpost-pole)" />
      <path d={pole} filter="url(#signpost-grain)" opacity=".12" />
      {/* The socket's shadow wraps round the pole, so its edge is an arch too. */}
      <g clipPath="url(#signpost-pole-shape)">
        <path d={pipe(18, 20, 44, ry, ry)} fill="#08090c" fillOpacity=".3" filter="url(#signpost-soft)" />
        <path d={pipe(18, 20, 36, ry, ry)} fill="#08090c" fillOpacity=".6" filter="url(#signpost-soft)" />
      </g>
      <motion.g style={{ transform: skew, transformBox: "view-box", transformOrigin: "0 0" }}>
        <path d={pipe(18, -4, 30, ry * 1.2, ry)} fill="url(#signpost-socket)" />
        <path d={pipe(18, -4, 30, ry * 1.2, ry)} filter="url(#signpost-grain)" opacity=".08" />
        <path d={arch(18, -4, ry * 1.2)} fill="none" stroke="#3a3836" strokeOpacity=".75" strokeWidth=".9" />
        {/* a rolled lip */}
        <path d={arch(18, 26.8, ry)} fill="none" stroke="#2e2f33" strokeOpacity=".5" strokeWidth=".8" />
        <path d={arch(18, 28, ry)} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth=".9" />
        <path d={arch(18, 30, ry)} fill="none" stroke="#17181b" strokeWidth="1.1" />
      </motion.g>
    </g>
  );
};

// Boards start three quarters of a turn back, edge-on, and whirl round to their angle.
const awayFrom = (angle: number) => (angle > 0 ? 268 : -268);

type BoardProps = {
  sign: Sign;
  index: number;
  shown: boolean;
  rotateY: MotionValue<number>;
  active: number | null; // the board being pointed at
  entered: boolean; // once anything has been pointed at, nothing waits for the entrance
  onActive: (index: number | null) => void;
};

const Board = ({ sign, index, shown, rotateY, active, entered, onActive }: BoardProps) => {
  const calm = useReducedMotion() ?? false;
  const { label, href, angle, hang, paint, letter } = sign;

  // Swinging one board shakes the post, so the others rattle, the further the later.
  const state = !shown ? "hidden" : calm || active === null ? "shown" : active === index ? "hover" : ["shown", "jolt"];
  const kick = active !== null && active < index ? 6 : -6;
  // The sign is put up from the bottom board to the top one.
  const start = entered || calm ? 0 : 0.35 + (SIGNS.length - 1 - index) * 0.22;
  const write = entered || calm ? 0 : start + 0.5;

  const away = awayFrom(angle);
  // The paint's colours are for the rest angle; turning to face the viewer catches more light.
  const glare = useTransform(rotateY, angle > 0 ? [angle * 0.3, angle] : [angle, angle * 0.3], angle > 0 ? [0.16, 0] : [0, 0.3]);

  const hangX = BOARD.width * hang;
  const round = { borderRadius: 11 };

  return (
    <li className="absolute transform-3d" style={{ top: index * PITCH, left: POST_X - hangX, width: BOARD.width, height: BOARD.height }}>
      {/* The link itself stays flat: if it turned too, its edge would slip out from under the pointer. */}
      <motion.a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`${label} (opens in a new tab)`}
        onHoverStart={() => onActive(index)}
        onHoverEnd={() => onActive(null)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && onActive(index)}
        onBlur={() => onActive(null)}
        // Touch has no hover, so a tap plays the same moves.
        onPointerDown={(e) => e.pointerType === "touch" && onActive(index)}
        onPointerCancel={() => onActive(null)}
        onPointerUp={(e) => {
          if (e.pointerType === "touch") window.setTimeout(onActive, 1200, null);
        }}
        className="group block size-full outline-none transform-3d"
        initial="hidden"
        animate={state}
      >
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block text-white transform-3d"
          style={{ rotateY, transformOrigin: `${hangX}px 50%` }}
          variants={{
            hidden: { rotateY: away, opacity: 0 },
            shown: { rotateY: angle, opacity: 1 },
            hover: { rotateY: angle * 0.3, opacity: 1 },
            jolt: {
              rotateY: [null, angle + kick, angle - kick * 0.5, angle + kick * 0.2, angle],
              transition: { duration: 0.75, ease: "easeInOut", delay: Math.abs((active ?? index) - index) * 0.07 },
            },
          }}
          transition={calm ? { duration: 0 } : { rotateY: { ...SWING, damping: entered ? SWING.damping : 12, delay: start }, opacity: { duration: 0.15, delay: start } }}
        >
          {/* Thickness: the outline repeated backwards. */}
          {Array.from({ length: BOARD.depth }, (_, i) => (
            <span
              key={i}
              className="absolute inset-0"
              style={{ ...round, transform: `translateZ(${i - BOARD.depth}px)`, background: i === BOARD.depth - 1 ? "#6d9bff" : `linear-gradient(#5f8ff5, #1743ab 14%, #0b2c80 70%, #061a55)` }}
            />
          ))}

          <span
            className="absolute inset-0 flex overflow-hidden group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-sky-500"
            style={{
              ...round,
              background: paint,
              boxShadow: "inset 0 1px 0.5px rgb(190 214 255 / .85), inset 0 -1.5px 1px rgb(2 20 90 / .55), inset -1.5px 0 1px rgb(150 188 255 / .45), inset 1px 0 1px rgb(2 24 100 / .3)",
            }}
          >
            {/* Shading goes on the paint, under the lettering, which stays bright. */}
            <motion.span className="absolute inset-0 bg-[#5f90ff]" style={{ opacity: glare }} />
            {/* The bars' own shadows, tight against the paint. */}
            {[index > 0 && "-top-1", "-bottom-1"].map(
              (at) => at && <span key={at} className={`absolute h-5 w-20 rounded-sm bg-[#000f3d]/55 blur-[4px] ${at}`} style={{ left: hangX - 45 }} />,
            )}
            {/* The joint above throws a long shadow down to the left, darkest where it starts. */}
            {index > 0 && (
              <>
                <span className="absolute h-[54px] w-[150px] rounded-full bg-[#000d38]/45 blur-[13px]" style={{ left: hangX - 122, top: -12, transform: "rotate(-27deg)" }} />
                <span className="absolute h-[30px] w-[62px] rounded-full bg-[#000a2b]/80 blur-[7px]" style={{ left: hangX - 45, top: -4, transform: "rotate(-14deg)" }} />
              </>
            )}
            {/* While pointed at, faint chevrons stream along the paint behind the name. */}
            <motion.span
              className="absolute inset-0 mask-[linear-gradient(90deg,transparent,#000_30%)]"
              variants={{ hidden: { opacity: 0 }, shown: { opacity: 0 }, hover: { opacity: 1 } }}
              transition={{ duration: 0.3 }}
            >
              <motion.svg
                width={BOARD.width + 100}
                height={BOARD.height}
                className="absolute top-0 -left-[50px]"
                variants={{
                  hidden: { x: 0 },
                  shown: { x: 0, transition: { duration: 0 } },
                  hover: { x: [0, 46], transition: { duration: 0.9, ease: "linear", repeat: Infinity } },
                }}
              >
                {Array.from({ length: 8 }, (_, i) => (
                  <path key={i} d="M0 0h18l24 40-24 40H0l24-40Z" transform={`translate(${i * 46} 0)`} fill="#fff" opacity=".1" />
                ))}
              </motion.svg>
            </motion.span>
            <span className="relative flex flex-1 items-center pl-5 text-[22px] leading-none sm:text-[27px] font-light tracking-tight perspective-[300px]">
              {[...label].map((char, i) => {
                const { hidden, hover } = letter(i);
                const land = write + 0.3 + i * 0.05;
                return (
                  <span key={i} className="relative inline-block">
                    <motion.span
                      className="inline-block"
                      variants={{
                        hidden: { opacity: 0, ...hidden },
                        shown: {
                          opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, rotateX: 0,
                          transition: calm ? { duration: 0 } : { type: "spring", stiffness: 240, damping: 13, delay: entered ? 0 : land + 0.13, opacity: { duration: 0.08, delay: entered ? 0 : land + 0.13 } },
                        },
                        // Lists every property: one left out would fall back to its hidden value.
                        hover: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, rotateX: 0, ...hover, transition: { duration: 0.6, ease: EASE, delay: 0.12 + i * 0.045 } },
                      }}
                    >
                      {char}
                    </motion.span>
                    {/* Every letter starts out as a chevron, which darts off as the letter lands. */}
                    <motion.span
                      className="absolute inset-0 flex items-center justify-center"
                      variants={{
                        hidden: { opacity: 0, x: -10, scaleY: 0.4 },
                        shown: entered || calm
                          ? { opacity: 0, transition: { duration: 0 } }
                          : { opacity: [0, 1, 1, 0], x: [-10, 0, 0, 16], scaleY: [0.4, 1, 1, 0.5], transition: { duration: 0.34, times: [0, 0.3, 0.5, 1], delay: land } },
                        hover: { opacity: 0 },
                      }}
                    >
                      <Chevron size={22} />
                    </motion.span>
                  </span>
                );
              })}
            </span>

            <motion.span
              className="my-2.5 w-px origin-top bg-white/60"
              variants={{ hidden: { scaleY: 0 }, shown: { scaleY: 1 }, hover: { scaleY: 1 } }}
              transition={{ duration: calm ? 0 : 0.4, ease: EASE, delay: entered ? 0 : write + 0.55 }}
            />

            <span className="relative w-[62px] overflow-hidden">
              <motion.svg
                viewBox="0 0 20 20"
                className="absolute inset-0 m-auto size-7"
                fill="currentColor"
                variants={{ hidden: { x: -50, opacity: 0 }, shown: { x: 0, opacity: 1 }, hover: { x: 0, opacity: 1 } }}
                transition={calm ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 22, delay: entered ? 0 : write + 0.65 }}
              >
                <path d="M3 1.5v17L18 10Z" />
              </motion.svg>
            </span>

            {/* Over everything, so the name is hidden until the last chevron has gone by. */}
            <motion.span
              className="absolute inset-y-0 left-0"
              variants={{
                hidden: { x: -SWEEP.width },
                shown: { x: BOARD.width, transition: entered || calm ? { duration: 0 } : { duration: 0.95, delay: write, ease: [0.45, 0.05, 0.4, 1] } },
                hover: { x: [-SWEEP.width, BOARD.width], transition: { duration: 0.7, ease: [0.4, 0.1, 0.4, 1] } },
              }}
            >
              <Sweep />
            </motion.span>

            {/* A reflection slides over the paint as the board turns. */}
            <motion.span
              className="absolute inset-y-0 left-0 w-24 -skew-x-12 bg-linear-to-r from-transparent via-white/25 to-transparent"
              variants={{ hidden: { x: -130 }, shown: { x: -130, transition: { duration: 0 } }, hover: { x: 330, transition: { duration: 0.8, ease: EASE } } }}
            />
          </span>

        </motion.span>
      </motion.a>
    </li>
  );
};

const Signpost = () => {
  const ref = useRef<HTMLDivElement>(null);
  const calm = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const [entered, setEntered] = useState(false);
  const onActive = (index: number | null) => {
    setActive(index);
    if (index !== null) setEntered(true);
  };
  const shown = useInView(ref, { once: true, amount: 0.45 });
  // Shared by each board and the joints either side of it.
  const top = useMotionValue(awayFrom(SIGNS[0].angle));
  const middle = useMotionValue(awayFrom(SIGNS[1].angle));
  const bottom = useMotionValue(awayFrom(SIGNS[2].angle));
  const turns = [top, middle, bottom];

  const raise = {
    initial: false,
    animate: { y: shown ? 0 : 160, opacity: shown ? 1 : 0 },
    transition: calm ? { duration: 0 } : ({ type: "spring", stiffness: 120, damping: 17 } as const),
  };

  return (
    // Phones narrower than 360px get the whole thing a little smaller.
    <div ref={ref} className="relative origin-bottom-left max-[359px]:scale-[0.86]" style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT }}>
      {/* Leaning from the foot keeps boards, joints and pole square to each other. */}
      <div className="absolute inset-0" style={{ rotate: `${LEAN}deg`, transformOrigin: `${POST_X}px 100%` }}>
        <Metals />
        <motion.div aria-hidden="true" className="absolute inset-0" {...raise}>
          <svg className="absolute size-px overflow-visible" style={{ left: POST_X, top: 0 }}>
            <path d={`M-11 14A11 5 0 0 1 11 14L13.5 ${BOARDS_HEIGHT}H-13.5Z`} fill="url(#signpost-pole)" />
          </svg>
        </motion.div>
        {/* Perspective only reaches direct children, so it has to be on the list itself. */}
        <ul
          aria-label="Social links"
          className="absolute inset-0"
          style={{ perspective: EYE.distance, perspectiveOrigin: `${POST_X}px ${EYE.y}px` }}
        >
          {SIGNS.map((sign, i) => (
            <Board key={sign.label} sign={sign} index={i} shown={shown} rotateY={turns[i]} active={active} entered={entered} onActive={onActive} />
          ))}
        </ul>
        <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0" {...raise}>
          <svg className="absolute size-px overflow-visible" style={{ left: POST_X, top: 0 }}>
            <Joint y={PITCH - BOARD.gap / 2} above={top} below={middle} />
            <Joint y={2 * PITCH - BOARD.gap / 2} above={middle} below={bottom} />
            <Bar angle={bottom} y={BOARDS_HEIGHT - HOLD} />
            <Pole above={bottom} />
          </svg>
        </motion.div>
      </div>
    </div>
  );
};

export default Signpost;
