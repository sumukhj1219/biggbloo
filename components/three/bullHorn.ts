import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A big decorated bull horn in the Indian festival style: a body swept along a curve with a
 * round, tapering section, its root meant to be buried inside whatever it grows from, running out
 * along +X, then sweeping up and curling slightly back. The tip wears a gold horn cap (kombu
 * kuppi) with a flared lip and a round knob finial; gold bands with a bead ring wrap the horn
 * along its length. Units: about 2.4 long and 2.2 tall.
 */

/** Centre line of the horn: root (inside the wall), outwards along +X, up, and a little back. */
const PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.1, 0, 0),
  new THREE.Vector3(-0.4, 0, 0.02),
  new THREE.Vector3(0.4, 0.02, 0.05),
  new THREE.Vector3(1.2, 0.2, 0.15),
  new THREE.Vector3(1.8, 0.75, 0.2),
  new THREE.Vector3(2.0, 1.5, 0.1),
  new THREE.Vector3(1.85, 2.05, -0.05),
]);
/** Radius at the root and how it narrows towards the tip. */
const ROOT_RADIUS = 0.34;
const radiusAt = (t: number) => ROOT_RADIUS * Math.pow(1 - t, 0.85) + 0.004;

/** Where along the horn (0 = root, 1 = tip) the gold cap starts. */
const CAP_FROM = 0.74;
/** The cap is a sleeve, a little fatter than the horn under it. */
const CAP_SWELL = 1.12;
/** Gold bands along the horn, and where along it each sits. */
const BANDS = [0.36, 0.5, 0.62];

const LENGTH_SEGMENTS = 64;
const RADIAL_SEGMENTS = 20;

const frames = PATH.computeFrenetFrames(LENGTH_SEGMENTS, false);
const frameAt = (t: number) => Math.min(Math.round(t * LENGTH_SEGMENTS), LENGTH_SEGMENTS);

/** Sweep the round section from `from` to `to` (shares of the horn), radius scaled by `swell`. */
const sweep = (from: number, to: number, swell: number) => {
  const steps = Math.max(2, Math.round((to - from) * LENGTH_SEGMENTS));
  const positions: number[] = [];
  const index: number[] = [];
  const point = new THREE.Vector3();
  const offset = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const f = frameAt(t);
    PATH.getPointAt(t, point);
    const r = radiusAt(t) * swell;
    for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
      const a = (j / RADIAL_SEGMENTS) * Math.PI * 2;
      offset
        .copy(frames.normals[f])
        .multiplyScalar(Math.cos(a) * r)
        .addScaledVector(frames.binormals[f], Math.sin(a) * r);
      positions.push(point.x + offset.x, point.y + offset.y, point.z + offset.z);
    }
  }
  const ring = RADIAL_SEGMENTS + 1;
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < RADIAL_SEGMENTS; j++) {
      const a = i * ring + j;
      const b = a + ring;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

/** Turn a geometry built round +Z so it sits on the horn at `t`, square to the centre line. */
const placeOnHorn = (g: THREE.BufferGeometry, t: number) => {
  const tangent = PATH.getTangentAt(t);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent));
  g.translate(...PATH.getPointAt(t).toArray());
  return g;
};

/** A ring hugging the horn at `t`. */
const band = (t: number, thickness: number, swell = 1.04) =>
  placeOnHorn(new THREE.TorusGeometry(radiusAt(t) * swell, thickness, 10, 32), t);

/** Merge, keeping only position and normal so mixed primitives line up. */
const merge = (parts: THREE.BufferGeometry[]) => {
  const clean = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    return g;
  });
  return mergeGeometries(clean);
};

let geometries: { body: THREE.BufferGeometry; gold: THREE.BufferGeometry } | null = null;

const buildHorn = () => {
  // The body runs a little under the cap so no gap shows at its lip.
  const body = sweep(0, CAP_FROM + 0.02, 1);

  const gold: THREE.BufferGeometry[] = [sweep(CAP_FROM, 0.95, CAP_SWELL)];
  // Flared lip where the cap starts, and a thin bead ring just behind it.
  gold.push(band(CAP_FROM, radiusAt(CAP_FROM) * 0.18, CAP_SWELL));
  gold.push(band(CAP_FROM - 0.03, radiusAt(CAP_FROM) * 0.08, 1.02));
  // Round knob finial seated on the end of the cap, with a small collar under it.
  const capEnd = 0.95;
  const tip = PATH.getPointAt(capEnd);
  const tangent = PATH.getTangentAt(capEnd);
  const knobR = radiusAt(CAP_FROM) * 0.42;
  const knob = new THREE.SphereGeometry(knobR, 16, 12);
  knob.translate(...tip.clone().addScaledVector(tangent, knobR * 0.7).toArray());
  gold.push(knob, band(capEnd, knobR * 0.25, CAP_SWELL * 1.3));
  // Bands along the horn: a broad one with a thin bead ring either side.
  for (const t of BANDS) {
    const r = radiusAt(t);
    gold.push(band(t, r * 0.12));
    gold.push(band(t - 0.025, r * 0.05, 1.02));
    gold.push(band(t + 0.025, r * 0.05, 1.02));
  }
  return { body, gold: merge(gold) };
};

export type BullHornMaterials = { body: THREE.Material; gold: THREE.Material };

/** A new horn (geometry shared between horns): body plus gold fittings. */
export const createBullHorn = (materials: BullHornMaterials) => {
  geometries ??= buildHorn();
  const horn = new THREE.Group();
  for (const part of ["body", "gold"] as const) {
    const mesh = new THREE.Mesh(geometries[part], materials[part]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    horn.add(mesh);
  }
  return horn;
};
