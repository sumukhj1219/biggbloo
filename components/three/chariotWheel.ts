import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A temple-chariot wheel built from primitives, at unit radius with its axle along +Y (the same
 * layout as a Blender circle mesh, so it can stand in for one). Thick wooden rim with a darker
 * wooden tyre band, sixteen spokes alternating thick and thin with a medallion on each thick one, a turned hub
 * with banded collars, and brass studs round the rim. Parts are merged into one geometry per
 * material, so a wheel costs three draw calls.
 */

/** Spoke count; even ones are thick, odd ones thin. */
const SPOKES = 16;
/** Rim, measured from the axle at unit radius. */
const RIM_INNER = 0.8;
const RIM_OUTER = 0.95;
const RIM_HALF_WIDTH = 0.09;
/** Tyre band round the outside of the rim. */
const TYRE_HALF_WIDTH = 0.1;
/** Hub radius where the spokes meet it. */
const HUB = 0.2;
/** Brass studs per rim face. */
const STUDS = 24;

const SEGMENTS = 64;

/** Closed lathe (a profile spun round Y); points are (radius, y), listed round the outline. */
const lathe = (points: [number, number][]) =>
  new THREE.LatheGeometry(
    [...points, points[0]].map(([r, y]) => new THREE.Vector2(r, y)),
    SEGMENTS,
  );

/** A rounded-edged ring: radius from `inner` to `outer`, from -half to +half along the axle. */
const ring = (inner: number, outer: number, half: number) => {
  const e = Math.min(0.012, (outer - inner) / 4);
  return lathe([
    [inner, -half + e],
    [inner + e, -half],
    [outer - e, -half],
    [outer, -half + e],
    [outer, half - e],
    [outer - e, half],
    [inner + e, half],
    [inner, half - e],
  ]);
};

/** A spoke from the hub to the rim, tapering outwards, rotated to `angle` about the axle. */
const spoke = (angle: number, thick: boolean) => {
  const [hubR, rimR] = thick ? [0.045, 0.032] : [0.026, 0.02];
  const from = HUB - 0.02;
  const to = RIM_INNER + 0.02;
  // Cylinders run along Y; lay it along +X (narrow end outwards), then turn it into place.
  const g = new THREE.CylinderGeometry(rimR, hubR, to - from, 10, 1);
  g.rotateZ(-Math.PI / 2);
  g.translate((from + to) / 2, 0, 0);
  g.rotateY(angle);
  return g;
};

/** Medallion halfway along a thick spoke: a flattened lens, face-on to the viewer. */
const medallion = (angle: number) => {
  const g = new THREE.SphereGeometry(0.075, 16, 10);
  g.scale(1, 0.75, 1);
  g.translate((HUB + RIM_INNER) / 2, 0, 0);
  g.rotateY(angle);
  return g;
};

const buildWheel = () => {
  const wood: THREE.BufferGeometry[] = [
    ring(RIM_INNER, RIM_OUTER, RIM_HALF_WIDTH),
    // Turned hub: swells in the middle, narrows to the nave ends.
    lathe([
      [0.05, -0.22],
      [0.13, -0.22],
      [0.16, -0.19],
      [0.18, -0.13],
      [HUB + 0.02, -0.07],
      [HUB + 0.02, 0.07],
      [0.18, 0.13],
      [0.16, 0.19],
      [0.13, 0.22],
      [0.05, 0.22],
    ]),
  ];
  for (let i = 0; i < SPOKES; i++) {
    const angle = (i / SPOKES) * Math.PI * 2;
    const thick = i % 2 === 0;
    wood.push(spoke(angle, thick));
    if (thick) wood.push(medallion(angle));
  }

  const band: THREE.BufferGeometry[] = [ring(RIM_OUTER - 0.005, 1, TYRE_HALF_WIDTH)];
  // Collars binding each end of the hub.
  for (const y of [-0.15, 0.15]) {
    const collar = new THREE.TorusGeometry(0.175, 0.018, 8, SEGMENTS);
    collar.rotateX(Math.PI / 2);
    collar.translate(0, y, 0);
    band.push(collar);
  }

  const brass: THREE.BufferGeometry[] = [];
  // Axle cap poking out of both ends of the hub.
  const cap = new THREE.CylinderGeometry(0.075, 0.075, 0.54, 20);
  brass.push(cap);
  for (const y of [-RIM_HALF_WIDTH, RIM_HALF_WIDTH])
    for (let i = 0; i < STUDS; i++) {
      // Offset by half a step so studs sit between the spokes.
      const angle = ((i + 0.5) / STUDS) * Math.PI * 2;
      const stud = new THREE.SphereGeometry(0.022, 8, 6);
      stud.translate(
        Math.cos(angle) * (RIM_INNER + RIM_OUTER) / 2,
        y,
        -Math.sin(angle) * (RIM_INNER + RIM_OUTER) / 2,
      );
      brass.push(stud);
    }

  const merge = (parts: THREE.BufferGeometry[]) => {
    const merged = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    return merged;
  };
  return { wood: merge(wood), band: merge(band), brass: merge(brass) };
};

let geometries: ReturnType<typeof buildWheel> | null = null;

export type ChariotWheelMaterials = {
  wood: THREE.Material;
  band: THREE.Material;
  brass: THREE.Material;
};

/** A new chariot wheel (unit radius, axle along +Y); geometry is shared between all wheels. */
export const createChariotWheel = (materials: ChariotWheelMaterials) => {
  geometries ??= buildWheel();
  const wheel = new THREE.Group();
  for (const part of ["wood", "band", "brass"] as const) {
    const mesh = new THREE.Mesh(geometries[part], materials[part]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    wheel.add(mesh);
  }
  return wheel;
};
