import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A giant South Indian temple-hall pillar in a clean, plain form, built to stand in for a Blender
 * cylinder of the same radius and height (axis along Y). From the bottom: a two-step square plinth,
 * a shaft of alternating square blocks and octagonal sections with a thin band at each joint, a
 * turned capital (pot and flare), a square abacus and a crossed bracket with rounded ends. All parts
 * are merged into one geometry.
 */

const smooth = (g: THREE.BufferGeometry) => g.toNonIndexed();
const faceted = (g: THREE.BufferGeometry) => {
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
};

const box = (w: number, h: number, y: number) => {
  const g = new THREE.BoxGeometry(w, h, w);
  g.translate(0, y + h / 2, 0);
  return faceted(g);
};

/** An octagonal prism, a flat face turned to the front. */
const octagon = (r: number, h: number, y: number) => {
  const g = new THREE.CylinderGeometry(r, r, h, 8, 1);
  g.rotateY(Math.PI / 8);
  g.translate(0, y + h / 2, 0);
  return faceted(g);
};

/** A turned profile spun round Y; points are (radius, height above `y`), bottom to top. */
const turned = (points: [number, number][], y: number) => {
  const g = new THREE.LatheGeometry(
    points.map(([r, h]) => new THREE.Vector2(r, h)),
    48,
  );
  g.translate(0, y, 0);
  return smooth(g);
};

/** One arm of the crossed bracket along X: a beam with a rounded end on each side. */
const bracketArm = (r: number, y: number, h: number, turn: number) => {
  const length = 2.1 * r;
  const depth = 0.55 * r;
  const beam = new THREE.BoxGeometry(length - h, h, depth);
  beam.translate(0, y + h / 2, 0);
  const parts = [faceted(beam)];
  for (const side of [-1, 1]) {
    const end = new THREE.CylinderGeometry(h / 2, h / 2, depth, 24);
    end.rotateX(Math.PI / 2);
    end.translate(side * (length - h) / 2, y + h / 2, 0);
    parts.push(smooth(end));
  }
  for (const p of parts) p.rotateY(turn);
  return parts;
};

const buildGiantPillar = (r: number, bottom: number, top: number) => {
  const height = top - bottom;
  /** Height unit: follows the radius, but squeezes on a squat pillar. */
  const u = Math.min(r * 0.5, height / 10);
  const parts: THREE.BufferGeometry[] = [];
  let y = bottom;

  // Plinth: two plain square steps.
  parts.push(box(2.2 * r, 0.5 * u, y));
  y += 0.5 * u;
  parts.push(box(1.95 * r, 0.35 * u, y));
  y += 0.35 * u;

  // Capital heights are fixed; the shaft takes what's left.
  const capital = (1.3 + 0.35 + 0.9) * u;
  const shaftTop = top - capital;

  // Shaft: square blocks and octagonal sections in turn, starting and ending on a square block,
  // with a thin band where they meet.
  const sections = Math.max(3, 2 * Math.round((shaftTop - y) / (5 * u)) + 1);
  const sectionHeight = (shaftTop - y) / sections;
  const band = 0.1 * u;
  for (let i = 0; i < sections; i++) {
    parts.push(i % 2 === 0 ? box(1.6 * r, sectionHeight, y) : octagon(0.8 * r, sectionHeight, y));
    if (i > 0) parts.push(box(1.7 * r, band, y - band / 2));
    y += sectionHeight;
  }

  // Capital: a pot rising into a flared lip, then the square abacus.
  parts.push(
    turned(
      [
        [0, 0],
        [0.7 * r, 0],
        [0.9 * r, 0.35 * u],
        [0.9 * r, 0.65 * u],
        [0.65 * r, 0.95 * u],
        [0.65 * r, 1.05 * u],
        [1.0 * r, 1.3 * u],
        [0, 1.3 * u],
      ],
      y,
    ),
  );
  y += 1.3 * u;
  parts.push(box(2 * r, 0.35 * u, y));
  y += 0.35 * u;

  // Crossed bracket, its top flush with the original cylinder's top.
  const armH = top - y;
  parts.push(...bracketArm(r, y, armH, 0), ...bracketArm(r, y, armH, Math.PI / 2));

  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
};

/**
 * Giant pillar geometry matching a Y-axis cylinder's bounding box (centred on its axis): same
 * radius, same bottom and top.
 */
export const giantPillarGeometry = (bounds: THREE.Box3) => {
  const r = (bounds.max.x - bounds.min.x) / 2;
  const g = buildGiantPillar(r, bounds.min.y, bounds.max.y);
  g.translate((bounds.min.x + bounds.max.x) / 2, 0, (bounds.min.z + bounds.max.z) / 2);
  return g;
};
