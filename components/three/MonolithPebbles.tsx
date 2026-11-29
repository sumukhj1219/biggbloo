"use client";

import { useLayoutEffect } from "react";
import * as THREE from "three";

// Black metal pebbles (dark chrome reflecting a studio environment): a brighter cap where the pebble bulges
// out, darker sides, and polished and brushed patches. Local +Y of each pebble points out of the surface it
// sits on (true for the instanced ones below and the hand-placed GLB pebbles).
const PEBBLE_PARS_VERTEX = `
varying vec3 vPebblePos;
varying vec3 vPebbleNormal;
`;
const PEBBLE_VERTEX = `
vPebblePos = position;
vPebbleNormal = normal;
`;
const PEBBLE_PARS_FRAGMENT = `
uniform sampler2D noiseMap;
uniform float pebbleUnit;
varying vec3 vPebblePos;
varying vec3 vPebbleNormal;
`;
const PEBBLE_FRAGMENT = `
vec3 pp = vPebblePos * pebbleUnit;
float cap = smoothstep(0.1, 0.9, normalize(vPebbleNormal).y);
vec3 base = diffuseColor.rgb;
vec3 stone = mix(base * 0.6, base * 1.2, cap);
float grain = texture2D(noiseMap, pp.xz * 0.9 + pp.y * 0.35).r;
diffuseColor.rgb = stone;
`;

// Patches of mirror polish and brushed metal.
const PEBBLE_SURFACE = `
roughnessFactor = mix(roughnessFactor * 0.55, roughnessFactor * 1.6, grain);
`;

const METALNESS = 0.9;
const ROUGHNESS = 0.22;
// Black metal still reflects a little; this keeps its glints and sheen visible.
const ENV_INTENSITY = 1.6;

/**
 * `envMap` is what the metal reflects; without one metal renders nearly black.
 * `unit` scales pebble-local positions so the speckle size is the same on big and small pebbles.
 */
export const createPebbleMaterial = (
  noiseMap: THREE.Texture,
  envMap: THREE.Texture,
  color = "#ffffff",
  unit = 1,
) => {
  const material = new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    metalness: METALNESS,
    roughness: ROUGHNESS,
    envMap,
    envMapIntensity: ENV_INTENSITY,
  });
  material.customProgramCacheKey = () => "pebble";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.noiseMap = { value: noiseMap };
    shader.uniforms.pebbleUnit = { value: unit };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${PEBBLE_PARS_VERTEX}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${PEBBLE_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${PEBBLE_PARS_FRAGMENT}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${PEBBLE_FRAGMENT}`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n${PEBBLE_SURFACE}`);
  };
  return material;
};

// Black metal in a few depths, from gunmetal to near-black, so neighbours don't look identical.
const PALETTE: [color: string, weight: number][] = [
  ["#3a3a40", 0.4],
  ["#2e2e33", 0.35],
  ["#45454b", 0.25],
];

const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A chunky rounded stone: a jittered icosphere, flat shaded. Unit-ish size; instances scale it. */
const pebbleGeometry = (rand: () => number) => {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const shared = new Map<string, number>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Non-indexed geometry: jitter each shared corner the same way so the stone stays closed.
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!shared.has(key)) shared.set(key, 0.82 + rand() * 0.3);
    v.multiplyScalar(shared.get(key)!);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
};

type Face = { normal: THREE.Vector3; tangent: THREE.Vector3 };
const FACES: Record<"about" | "works" | "games" | "interests", Face> = {
  about: { normal: new THREE.Vector3(1, 0, 0), tangent: new THREE.Vector3(0, 0, 1) },
  works: { normal: new THREE.Vector3(0, 0, 1), tangent: new THREE.Vector3(1, 0, 0) },
  games: { normal: new THREE.Vector3(-1, 0, 0), tangent: new THREE.Vector3(0, 0, 1) },
  interests: { normal: new THREE.Vector3(0, 0, -1), tangent: new THREE.Vector3(1, 0, 0) },
};

/** A patch of pebbles on one face: `u` across the face (-1..1), `h` up it (monolith-local y). */
type Patch = {
  face: keyof typeof FACES;
  count: number;
  u: [number, number];
  h: [number, number];
  /** Bias toward the low end of `h` (1 = even, higher = hugs the bottom). */
  sink?: number;
  size: [number, number];
};

// Monolith-local heights: the base is at -5, planks start near 3.9, the About title sits around
// 1.5-2.5 and the Works screens fill that face from about -3.9 up. Patches keep clear of those.
const PATCHES: Patch[] = [
  ...(Object.keys(FACES) as (keyof typeof FACES)[]).map(
    (face): Patch => ({ face, count: 15, u: [-1, 1], h: [-5, -4.1], sink: 2, size: [0.084, 0.168] }),
  ),
  // Trails climbing the corners, thinning out as they go.
  ...(["about", "games", "interests"] as const).flatMap((face): Patch[] => [
    { face, count: 6, u: [0.82, 1], h: [-4.3, 1.2], sink: 1.8, size: [0.056, 0.119] },
    { face, count: 6, u: [-1, -0.82], h: [-4.3, 0.4], sink: 1.8, size: [0.056, 0.119] },
  ]),
  // Encrusted patches on the two plain faces.
  { face: "games", count: 12, u: [-0.75, -0.05], h: [-1.2, 0.6], size: [0.049, 0.112] },
  { face: "interests", count: 10, u: [0.1, 0.7], h: [0.6, 2.3], size: [0.049, 0.105] },
  { face: "interests", count: 6, u: [-0.6, -0.2], h: [-2.6, -1.8], size: [0.056, 0.105] },
];

const UP = new THREE.Vector3(0, 1, 0);

const scatter = (monolith: THREE.Mesh, rand: () => number) => {
  monolith.geometry.computeBoundingBox();
  const box = monolith.geometry.boundingBox!;
  const center = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const reach = half.length() * 2;
  const probe = new THREE.Mesh(monolith.geometry);
  const raycaster = new THREE.Raycaster();
  // Hand-placed GLB pebbles share the monolith's parent and rotation, so an offset puts them in its space.
  const placed: { at: THREE.Vector3; size: number }[] = (monolith.parent?.children ?? [])
    .filter((obj) => obj.name.startsWith("pebble"))
    .map((obj) => ({ at: obj.position.clone().sub(monolith.position), size: 0.12 }));
  const matrices: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();

  PATCHES.forEach(({ face, count, u, h, sink = 1, size }) => {
    const { normal, tangent } = FACES[face];
    const across = Math.abs(tangent.dot(half));
    for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
      const t = Math.pow(rand(), sink);
      const height = h[0] + (h[1] - h[0]) * t;
      const side = u[0] + (u[1] - u[0]) * rand();
      const origin = center
        .clone()
        .setY(height)
        .addScaledVector(tangent, side * across)
        .addScaledVector(normal, reach);
      raycaster.set(origin, normal.clone().negate());
      const [hit] = raycaster.intersectObject(probe, false);
      if (!hit?.face) continue;
      // Bigger stones toward the bottom of their patch.
      const s = size[0] + (size[1] - size[0]) * (0.35 + 0.65 * rand()) * (1 - t * 0.4);
      if (placed.some(({ at, size: o }) => at.distanceTo(hit.point) < (s + o) * 0.8)) continue;
      placed.push({ at: hit.point.clone(), size: s });
      const n = hit.face.normal.clone().normalize();
      q.setFromUnitVectors(UP, n).multiply(spin.setFromAxisAngle(UP, rand() * Math.PI * 2));
      const scale = new THREE.Vector3(s * (0.9 + rand() * 0.35), s * (0.5 + rand() * 0.2), s);
      const position = hit.point.clone().addScaledVector(n, scale.y * 0.25);
      matrices.push(new THREE.Matrix4().compose(position, q, scale));
      i++;
    }
  });
  return matrices;
};

const pickColor = (rand: () => number) => {
  let r = rand();
  for (const [color, weight] of PALETTE) {
    if ((r -= weight) <= 0) return color;
  }
  return PALETTE[0][0];
};

export const MONOLITH_PEBBLES = "monolith-pebbles";
const SEED = 7;

/** Encrusts the monolith with stylized pebbles; they ride along with it (spin, rise, sink). */
type MonolithPebblesProps = { monolith: THREE.Mesh; noiseMap: THREE.Texture; envMap: THREE.Texture };

const MonolithPebbles = ({ monolith, noiseMap, envMap }: MonolithPebblesProps) => {
  useLayoutEffect(() => {
    const rand = mulberry32(SEED);
    const geometry = pebbleGeometry(rand);
    const matrices = scatter(monolith, rand);
    const material = createPebbleMaterial(noiseMap, envMap);
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    const color = new THREE.Color();
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(pickColor(rand)));
    });
    mesh.name = MONOLITH_PEBBLES;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Keeps the scene's material pass off it, and lets the monolith's ground clip reach it.
    mesh.userData.keepMaterial = true;
    mesh.userData.clipWithParent = true;
    monolith.add(mesh);
    return () => {
      monolith.remove(mesh);
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    };
  }, [monolith, noiseMap, envMap]);
  return null;
};

export default MonolithPebbles;
