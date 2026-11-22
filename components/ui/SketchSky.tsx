/**
 * Blue sky with clouds drawn in a vintage engraving style: each cloud is a stack of lobes with
 * scalloped tops outlined in thin ink, contour hatching along each lobe's shaded belly, concentric
 * shading arcs tucked under every scallop, and long thin streaks trailing off the flat bottoms.
 * One static, procedurally generated SVG; a light displacement filter gives the hand-drawn wobble.
 */

/**
 * Palette tuned to the model (wood browns, cream, cement grey, warm brownish light): a dusty,
 * slightly desaturated blue that warms to a cream horizon, with sepia ink and cream clouds.
 */
const SKY = ["#8db1c8", "#bfd0d3", "#ecdfc8"];
const INK = "#4a3a2c";
const PAPER = "#f5ecdb";
const PENCIL = "#5b6a72";

/** Drawing space; the SVG covers the screen with "slice", so this is roughly a 16:10 canvas. */
const W = 1600;
const H = 1000;

type Cloud = { x: number; y: number; w: number; h: number; seed: number };

/**
 * The clouds layer is two screens tall (CLOUD_H) and scrolls up one screen over the whole page,
 * so only two or three clouds are in view at a time. Spread down the layer, alternating sides.
 */
const CLOUD_H = H * 2;
const CLOUDS: Cloud[] = [
  { x: 360, y: 230, w: 420, h: 100, seed: 1 },
  { x: 1250, y: 470, w: 380, h: 105, seed: 3 },
  { x: 520, y: 930, w: 340, h: 92, seed: 4 },
  { x: 1180, y: 1380, w: 340, h: 88, seed: 6 },
  { x: 380, y: 1740, w: 360, h: 95, seed: 5 },
];

/** Small deterministic PRNG so the clouds look the same on every render. */
const rng = (seed: number) => {
  let s = (seed * 7919) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
};

type Lobe = { x: number; y: number; w: number; h: number };
type Bump = { cx: number; cy: number; r: number };

const f = (n: number) => n.toFixed(1);

/**
 * One lobe: scallops (small arcs) strung along an arch, then a nearly flat, slightly wavy base.
 * Also returns each scallop's circle so it can be shaded from inside.
 */
const lobeShape = ({ x, y, w, h }: Lobe, rand: () => number) => {
  const n = 4 + Math.floor(rand() * 4);
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const arch = Math.pow(Math.sin(Math.PI * t), 0.6);
    const edge = i === 0 || i === n;
    const lift = edge ? 0.15 : 0.3 + 0.7 * arch * (0.7 + rand() * 0.6);
    return [x - w / 2 + t * w + (edge ? 0 : (rand() - 0.5) * (w / n) * 0.3), y - h * lift] as const;
  });

  const bumps: Bump[] = [];
  let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1];
    const [qx, qy] = pts[i];
    const half = Math.hypot(qx - px, qy - py) / 2;
    const r = half * (1.05 + rand() * 0.6);
    d += ` A ${f(r)} ${f(r)} 0 0 1 ${f(qx)} ${f(qy)}`;
    // The arc bulges up, so its circle's centre sits below the chord.
    const mx = (px + qx) / 2;
    const my = (py + qy) / 2;
    const off = Math.sqrt(Math.max(r * r - half * half, 0));
    const nx = -(qy - py) / (2 * half);
    const ny = (qx - px) / (2 * half);
    bumps.push({ cx: mx + nx * off, cy: my + ny * off, r });
  }
  const sag = (rand() - 0.5) * h * 0.12;
  d += ` L ${f(x + w / 2)} ${f(y)} Q ${f(x)} ${f(y + sag)} ${f(x - w / 2)} ${f(y)} Z`;
  return { d, bumps };
};

/** Contour hatching along the belly: lines that follow the base, densest at the bottom. */
const bellyHatch = ({ x, y, w, h }: Lobe) => {
  const lines: { d: string; o: number }[] = [];
  const spacing = 2.8;
  const count = Math.floor((h * 0.75) / spacing);
  for (let k = 0; k < count; k++) {
    const yk = y - k * spacing;
    const t = k / count;
    lines.push({
      d: `M ${f(x - w / 2 - 6)} ${f(yk)} Q ${f(x)} ${f(yk - 3 - t * 4)} ${f(x + w / 2 + 6)} ${f(yk)}`,
      o: 0.95 * Math.pow(1 - t, 1.1),
    });
  }
  return lines;
};

/** Concentric arcs along the lower inside of each scallop, like the shade under its rim. */
const scallopShade = (bumps: Bump[]) =>
  bumps.flatMap(({ cx, cy, r }) =>
    [0.88, 0.74, 0.6, 0.46].map((k) => {
      const rr = r * k;
      const a0 = Math.PI * 0.02;
      const a1 = Math.PI * 0.85;
      return `M ${f(cx + rr * Math.cos(a0))} ${f(cy + rr * Math.sin(a0))} A ${f(rr)} ${f(rr)} 0 0 1 ${f(cx + rr * Math.cos(a1))} ${f(cy + rr * Math.sin(a1))}`;
    }),
  );

/** Long thin streaks trailing off either end of the base. */
const streaks = ({ x, y, w }: Cloud, rand: () => number) =>
  Array.from({ length: 3 + Math.floor(rand() * 3) }, (_, i) => {
    const left = rand() < 0.5;
    const yy = y + 2 + i * 3 + rand() * 2;
    const len = w * (0.25 + rand() * 0.3);
    const start = left ? x - w * (0.35 + rand() * 0.2) : x + w * (0.1 + rand() * 0.2);
    return { d: `M ${f(start)} ${f(yy)} L ${f(start + len)} ${f(yy)}`, o: 0.35 + rand() * 0.35 };
  });

/**
 * A cloud is a tall back lobe, sometimes a middle lobe off to the other side, and a long low
 * front lobe covering their bases — so the tops billow at different heights.
 */
const buildCloud = (c: Cloud) => {
  const rand = rng(c.seed);
  const side = rand() < 0.5 ? -1 : 1;
  const back: Lobe = {
    x: c.x + side * c.w * (0.05 + rand() * 0.18),
    y: c.y - c.h * 0.42,
    w: c.w * (0.5 + rand() * 0.2),
    h: c.h,
  };
  const middle: Lobe | null =
    rand() < 0.65
      ? { x: c.x - side * c.w * (0.18 + rand() * 0.12), y: c.y - c.h * 0.22, w: c.w * 0.45, h: c.h * 0.75 }
      : null;
  const front: Lobe = { x: c.x, y: c.y, w: c.w, h: c.h * 0.6 };
  const lobes = [back, middle, front]
    .filter((l) => l !== null)
    .map((l) => ({ lobe: l, ...lobeShape(l, rand) }));
  return { lobes, streaks: streaks(c, rand) };
};

const CLOUD_ART = CLOUDS.map((c) => ({ seed: c.seed, ...buildCloud(c) }));

/** Hand-drawn wobble: turbulence displacing the strokes a couple of pixels. */
const Wobble = ({ id, seed, scale, freq }: { id: string; seed: number; scale: number; freq: number }) => (
  <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves="2" seed={seed} result="n" />
    <feDisplacementMap in="SourceGraphic" in2="n" scale={scale} xChannelSelector="R" yChannelSelector="G" />
  </filter>
);

/** Fixed backdrop: the sky gradient worked over with faint coloured-pencil strokes. */
export const SketchSkyBackdrop = ({ className }: { className?: string }) => (
  <svg aria-hidden className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="sketch-sky-fill" x1="0" y1="0" x2="0" y2="1">
        {SKY.map((c, i) => (
          <stop key={c} offset={i / (SKY.length - 1)} stopColor={c} />
        ))}
      </linearGradient>
      <pattern id="sketch-sky-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
        <line x1="0" y1="0" x2="0" y2="9" stroke="#ffffff" strokeWidth="1.4" strokeOpacity="0.22" />
      </pattern>
      <pattern id="sketch-sky-cross" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
        <line x1="0" y1="0" x2="0" y2="7" stroke={PENCIL} strokeWidth="1" strokeOpacity="0.16" />
      </pattern>
      <linearGradient id="sketch-sky-fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="1" />
        <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <mask id="sketch-sky-top">
        <rect width={W} height={H} fill="url(#sketch-sky-fade)" />
      </mask>
      <Wobble id="sketch-sky-wobble-sky" seed={5} scale={8} freq={0.035} />
    </defs>
    <rect width={W} height={H} fill="url(#sketch-sky-fill)" />
    <g filter="url(#sketch-sky-wobble-sky)">
      <rect width={W} height={H} fill="url(#sketch-sky-hatch)" />
      <rect width={W} height={H} fill="url(#sketch-sky-cross)" mask="url(#sketch-sky-top)" />
    </g>
  </svg>
);

/**
 * The engraved clouds, on a layer two screens tall (size it to twice the viewport height and move
 * it up as the page scrolls).
 */
export const SketchSkyClouds = ({ className }: { className?: string }) => (
  <svg
    aria-hidden
    className={className}
    viewBox={`0 0 ${W} ${CLOUD_H}`}
    preserveAspectRatio="xMidYMin slice"
  >
    <defs>
      <Wobble id="sketch-sky-wobble-ink" seed={3} scale={3} freq={0.05} />
      {CLOUD_ART.flatMap(({ seed, lobes }) =>
        lobes.map(({ d }, i) => (
          <clipPath key={`${seed}-${i}`} id={`sketch-sky-lobe-${seed}-${i}`}>
            <path d={d} />
          </clipPath>
        )),
      )}
    </defs>
    <g filter="url(#sketch-sky-wobble-ink)" stroke={INK} fill="none" strokeLinecap="round">
      {CLOUD_ART.map(({ seed, lobes, streaks: trail }) => (
        <g key={seed}>
          {trail.map((s, i) => (
            <path key={i} d={s.d} strokeWidth="0.9" strokeOpacity={s.o} />
          ))}
          {/* Back lobe first, so the front one covers its lower half. */}
          {lobes.map(({ d, lobe, bumps }, i) => (
            <g key={i}>
              <path d={d} fill={PAPER} stroke="none" />
              <g clipPath={`url(#sketch-sky-lobe-${seed}-${i})`}>
                {bellyHatch(lobe).map((l, k) => (
                  <path key={k} d={l.d} strokeWidth="1.1" strokeOpacity={l.o} />
                ))}
                {scallopShade(bumps).map((a, k) => (
                  <path key={`s${k}`} d={a} strokeWidth="1" strokeOpacity="0.7" />
                ))}
              </g>
              <path d={d} strokeWidth="1.6" strokeOpacity="0.95" strokeLinejoin="round" />
            </g>
          ))}
        </g>
      ))}
    </g>
  </svg>
);
