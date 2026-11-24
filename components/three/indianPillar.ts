import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A carved South Indian temple pillar, built to stand in for a plain Blender cylinder of the same
 * radius and height (axis along Y). From the bottom: a stepped square plinth, a square block, an
 * octagonal shaft, a carved square band, a sixteen-sided shaft, a top block, then the capital: a
 * pot (kalasha), a lotus flare (padma), a square abacus (phalaka) and a crossed bracket (potika)
 * with rolled ends carrying the floor above. Bead strings, lotus petals and a medallion on each
 * face of the square blocks carry the carving. All parts are merged into one geometry.
 */

/** Smooth (turned) parts keep their normals; carved ones get flat normals so the facets read. */
const smooth = (g: THREE.BufferGeometry) => g.toNonIndexed();
const faceted = (g: THREE.BufferGeometry) => {
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
};

const box = (w: number, h: number, d: number, y: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, y + h / 2, 0);
  return g;
};

/** A prism with `sides` faces, a flat face turned to the front. */
const prism = (r: number, h: number, sides: number, y: number) => {
  const g = new THREE.CylinderGeometry(r, r, h, sides, 1);
  g.rotateY(Math.PI / sides);
  g.translate(0, y + h / 2, 0);
  return g;
};

/** A turned profile spun round Y; points are (radius, height above `y`), bottom to top. */
const turned = (points: [number, number][], y: number) => {
  const g = new THREE.LatheGeometry(
    points.map(([r, h]) => new THREE.Vector2(r, h)),
    32,
  );
  g.translate(0, y, 0);
  return g;
};

/** One arm of the bracket along X: a beam with a rolled scroll hanging under each end. */
const bracketArm = (r: number, u: number, y: number, turn: number) => {
  const length = 3.8 * r;
  const parts = [faceted(box(length, 0.5 * u, 0.9 * r, y))];
  for (const side of [-1, 1]) {
    const roll = new THREE.CylinderGeometry(0.28 * u, 0.28 * u, 0.9 * r, 16);
    roll.rotateX(Math.PI / 2);
    roll.translate(side * (length / 2 - 0.3 * u), y, 0);
    parts.push(smooth(roll));
  }
  for (const p of parts) p.rotateY(turn);
  return parts;
};

/** A string of beads round a square block's edge at height `y`: a thin rounded ring. */
const beads = (r: number, u: number, y: number) => {
  const g = new THREE.TorusGeometry(r, 0.06 * u, 6, 4);
  g.rotateX(Math.PI / 2);
  g.rotateY(Math.PI / 4);
  // A 4-segment torus is a diamond; stretch it to wrap a square of half-width `r`.
  g.scale(Math.SQRT2, 1, Math.SQRT2);
  g.translate(0, y, 0);
  return smooth(g);
};

/** A carved medallion (a lotus boss) on each face of a square block of half-width `half`. */
const medallions = (half: number, size: number, y: number) =>
  [0, 1, 2, 3].map((i) => {
    const g = new THREE.SphereGeometry(size, 12, 8);
    g.scale(1, 1, 0.35);
    g.translate(0, y, half);
    g.rotateY((i * Math.PI) / 2);
    return smooth(g);
  });

/** A ring of lotus petals round the axis at height `y`, opening upwards (`up`) or downwards. */
const petals = (radius: number, petal: number, y: number, up: boolean) =>
  Array.from({ length: 16 }, (_, i) => {
    const g = new THREE.SphereGeometry(petal, 8, 6);
    g.scale(0.55, 1.4, 0.3);
    g.rotateX(up ? -0.5 : 0.5);
    g.translate(0, y, radius);
    g.rotateY((i / 16) * Math.PI * 2);
    return smooth(g);
  });

/**
 * Widths follow the pillar's half-width `r`; heights follow `u`, which is `r` for slim pillars and
 * shrinks for squat ones so the carving still leaves room for a shaft.
 */
const buildPillar = (r: number, bottom: number, top: number) => {
  const u = Math.min(r, (top - bottom) / 14);
  const parts: THREE.BufferGeometry[] = [];
  let y = bottom;
  const stack = (g: THREE.BufferGeometry | THREE.BufferGeometry[], h: number) => {
    parts.push(...(Array.isArray(g) ? g : [g]));
    y += h;
  };

  // Base: stepped square plinth, a rounded cushion, then a square block with bead strings and a
  // medallion on each face.
  stack(faceted(box(2.8 * r, 0.5 * u, 2.8 * r, y)), 0.5 * u);
  stack(faceted(box(2.4 * r, 0.3 * u, 2.4 * r, y)), 0.3 * u);
  stack(
    smooth(turned([[0, 0], [1.05 * r, 0], [1.2 * r, 0.12 * u], [1.05 * r, 0.25 * u], [0, 0.25 * u]], y)),
    0.25 * u,
  );
  parts.push(faceted(box(2.15 * r, 0.15 * u, 2.15 * r, y)), beads(1.08 * r, u, y + 0.25 * u));
  parts.push(...medallions(r, 0.4 * Math.min(r, u), y + 0.75 * u));
  stack(faceted(box(2 * r, 1.5 * u, 2 * r, y)), 1.5 * u);
  parts.push(faceted(box(2.15 * r, 0.15 * u, 2.15 * r, y - 0.15 * u)), beads(1.08 * r, u, y - 0.25 * u));
  // Lotus petals rising from the block into the shaft.
  parts.push(...petals(0.85 * r, 0.25 * Math.min(r, u * 1.5), y + 0.15 * u, true));

  // Everything above the shaft's top block (pot 1.4u, seat 0.15u, abacus 0.3u, bracket and gap
  // 1.15u) is fixed; the shaft, top block included, takes whatever height is left.
  const capital = (1.4 + 0.15 + 0.3 + 1.15) * u;
  const shaft = Math.max(top - capital - y, 2 * u);

  // Shaft: octagonal, a carved square band with beads and medallions, sixteen-sided, a top block.
  const band = 0.8 * u;
  const topBlock = 0.9 * u;
  const lower = (shaft - band - topBlock) * 0.5;
  const upper = shaft - band - topBlock - lower;
  stack(faceted(prism(0.98 * r, lower, 8, y)), lower);
  parts.push(smooth(turned([[0, 0], [1.08 * r, 0], [1.08 * r, 0.08 * u], [0, 0.08 * u]], y)));
  parts.push(...medallions(0.95 * r, 0.3 * Math.min(r, u), y + band / 2));
  stack(faceted(box(1.9 * r, band, 1.9 * r, y)), band);
  parts.push(smooth(turned([[0, -0.08 * u], [1.08 * r, -0.08 * u], [1.08 * r, 0], [0, 0]], y)));
  stack(faceted(prism(0.92 * r, upper, 16, y)), upper);
  parts.push(beads(0.92 * r, u, y), ...medallions(0.9 * r, 0.3 * Math.min(r, u), y + topBlock / 2));
  stack(faceted(box(1.8 * r, topBlock, 1.8 * r, y)), topBlock);
  parts.push(beads(0.92 * r, u, y));

  // Capital: neck, pot with a ring round its belly, neck, lotus flare with drooping petals.
  parts.push(...petals(0.75 * r, 0.22 * Math.min(r, u * 1.5), y + 0.2 * u, false));
  const belly = new THREE.TorusGeometry(1.13 * r, 0.05 * u, 6, 32);
  belly.rotateX(Math.PI / 2);
  belly.translate(0, y + 0.7 * u, 0);
  parts.push(smooth(belly));
  stack(
    smooth(
      turned(
        [
          [0, 0],
          [0.6 * r, 0],
          [0.6 * r, 0.15 * u],
          [1.0 * r, 0.4 * u],
          [1.15 * r, 0.7 * u],
          [1.0 * r, 1.0 * u],
          [0.6 * r, 1.2 * u],
          [0.6 * r, 1.3 * u],
          [1.5 * r, 1.4 * u],
          [0, 1.4 * u],
        ],
        y,
      ),
    ),
    1.4 * u,
  );
  // Thin seat under the abacus, then the abacus itself.
  stack(faceted(box(1.9 * r, 0.15 * u, 1.9 * r, y)), 0.15 * u);
  stack(faceted(box(2.6 * r, 0.3 * u, 2.6 * r, y)), 0.3 * u);
  // Crossed bracket: two arms, its top flush with the original cylinder's top.
  const armY = top - 0.5 * u;
  parts.push(...bracketArm(r, u, armY, 0), ...bracketArm(r, u, armY, Math.PI / 2));
  // Block under the crossing to close the gap between abacus and bracket.
  parts.push(faceted(box(1.4 * r, armY - y, 1.4 * r, y)));

  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
};

const cache = new Map<string, THREE.BufferGeometry>();

/**
 * Pillar geometry matching a Y-axis cylinder's bounding box (centred on its axis): same radius,
 * same bottom and top. Geometry is shared between cylinders of the same size.
 */
export const indianPillarGeometry = (bounds: THREE.Box3) => {
  const r = (bounds.max.x - bounds.min.x) / 2;
  const key = [r, bounds.min.y, bounds.max.y, bounds.min.x + bounds.max.x, bounds.min.z + bounds.max.z]
    .map((n) => n.toFixed(4))
    .join(",");
  let g = cache.get(key);
  if (!g) {
    g = buildPillar(r, bounds.min.y, bounds.max.y);
    g.translate((bounds.min.x + bounds.max.x) / 2, 0, (bounds.min.z + bounds.max.z) / 2);
    cache.set(key, g);
  }
  return g;
};
