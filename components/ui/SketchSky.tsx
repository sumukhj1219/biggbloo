/**
 * The sky backdrop: a plain vertical gradient in one static SVG. (The clouds are drawn in 3D: see
 * components/three/SkyClouds.)
 */

/**
 * Evening sky, about three-quarters red: red from the top down past the middle, turning orange
 * only in the lowest quarter towards the horizon. (Stops are evenly spaced, top to bottom.)
 */
const SKY = ["#bf2c1b", "#c8301c", "#d0351e", "#d83d21", "#e2582a", "#ec7434"];

/** Drawing space; the SVG covers the screen with "slice", so this is roughly a 16:10 canvas. */
const W = 1600;
const H = 1000;

/** Fixed backdrop: the sky gradient. */
export const SketchSkyBackdrop = ({ className }: { className?: string }) => (
  <svg aria-hidden className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="sketch-sky-fill" x1="0" y1="0" x2="0" y2="1">
        {SKY.map((c, i) => (
          <stop key={c} offset={i / (SKY.length - 1)} stopColor={c} />
        ))}
      </linearGradient>
    </defs>
    <rect width={W} height={H} fill="url(#sketch-sky-fill)" />
  </svg>
);
