"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Text, useGLTF } from "@react-three/drei";
import { SketchSkyBackdrop, SketchSkyClouds } from "@/components/ui/SketchSky";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  animate,
  motion,
  useScroll,
  useTransform,
  type AnimationPlaybackControls,
} from "motion/react";

const FAVELA_URL = "/models/favella.glb";
/** The topmost building, framed on open; everything below is revealed by scrolling. */
const TOP_BUILDING = "Cube";
/** Once scrolling reaches this cube, further scrolling spins the tower about its vertical axis. */
const SPIN_MARKER = "Cube.010-scroll";
/** Total spin from the marker to the end of the scroll, in radians. */
const SPIN = -Math.PI / 2;

const FOV = 35;
/** Breathing room around the framed area, in world units. */
const MARGIN = 0.8;
/** Camera looks at the tower slightly from the side and from above. */
const VIEW_DIR = new THREE.Vector3(0.55, 0.18, 1).normalize();
/** Screen-right as seen from VIEW_DIR (worldUp × VIEW_DIR), used to push the model off-centre. */
const SCREEN_RIGHT = new THREE.Vector3(VIEW_DIR.z, 0, -VIEW_DIR.x).normalize();
/** Turn of the model about the vertical axis (radians); positive turns its front to the viewer's right. */
const MODEL_YAW = -Math.PI / 4;
/** Where the model's centre sits across the screen (0 = left edge, 0.5 = centre, 1 = right edge). */
const SCREEN_X = 0.7;
/** Share of the screen width the top building takes up on landscape screens (portrait fits it edge to edge). */
const SCREEN_SHARE = 0.25;

/** Colour of every light in the scene. */
const LIGHT_COLOR = "#d6d5d0";
/** Brownish ambient: warm tan from above, deeper brown bounce from below. */
const HEMI_SKY = "#d8c3a5";
const HEMI_GROUND = "#8a6a4c";

/** Rendered pixels per CSS pixel: native resolution, capped at 1.5× on high-density screens. */
const RENDER_SCALE: [min: number, max: number] = [1, 1.5];

/**
 * Colour per part, picked by the object's name prefix in the .glb. Anything not listed is white.
 * Lambert is the cheapest lit material.
 */
/** Wood brown shared by roofs, wood planks and planes. */
const WOOD_COLOR = "#7a5232";
// Houses (dirt), roofs and wood planks (grain) get their own shaded materials below instead.
const PART_COLORS: [prefix: string, color: string][] = [["Plane", WOOD_COLOR]];
const lambert = (color: string) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
const MATERIAL = lambert("#ffffff");
const PART_MATERIALS = PART_COLORS.map(([prefix, color]) => [prefix, lambert(color)] as const);

/**
 * Procedural wood grain, in each roof's own (object) space so it sticks to the roof as the camera
 * moves: noise-warped grain lines running along the roof's X axis plus fine fibres, brightening
 * and darkening the base colour. Set `alongZ` to turn the grain 90°.
 */
type WoodGrain = {
  /** Grain lines per unit. */
  lines: number;
  /** How wavy the lines are. */
  warp: number;
  /** Darkest and lightest multipliers on the base colour. */
  dark: number;
  light: number;
  /** Run the grain along the object's Z axis instead of X (e.g. along a plank's length). */
  alongZ?: boolean;
};
const WOOD_GRAIN: WoodGrain = {
  lines: 18,
  warp: 3,
  // Same range as the planks, now the roofs share their colour.
  dark: 0.75,
  light: 1.25,
};
/** Planks are long along their Z axis, so the grain follows their length. */
const PLANK_GRAIN: WoodGrain = { lines: 40, warp: 2, dark: 0.75, light: 1.25, alongZ: true };

const woody = (material: THREE.MeshLambertMaterial, grain: WoodGrain, key: string) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWoodPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWoodPos = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec3 vWoodPos;
        float woodHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float woodNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(woodHash(i), woodHash(i + vec2(1.0, 0.0)), u.x),
            mix(woodHash(i + vec2(0.0, 1.0)), woodHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          vec2 wp = ${grain.alongZ ? "vWoodPos.zx" : "vWoodPos.xz"};
          float warp = woodNoise(wp * vec2(1.5, 0.6)) * 2.0 + woodNoise(wp * 4.0) * 0.5;
          float grain = pow(sin(wp.y * ${grain.lines.toFixed(1)} + warp * ${grain.warp.toFixed(1)}) * 0.5 + 0.5, 3.0);
          float fibre = woodNoise(vec2(wp.x * 1.2, wp.y * 60.0));
          float wood = grain * 0.7 + fibre * 0.3;
          diffuseColor.rgb *= mix(${grain.dark.toFixed(2)}, ${grain.light.toFixed(2)}, wood);
        }`,
      );
  };
  material.customProgramCacheKey = () => key;
  return material;
};
const ROOF_MATERIAL = woody(lambert(WOOD_COLOR), WOOD_GRAIN, "favela-wood-roof");
const PLANK_MATERIAL = woody(lambert(WOOD_COLOR), PLANK_GRAIN, "favela-wood-plank");

/**
 * Patchy dirt on the white houses: blotches of WOOD_COLOR in some places and clean wall in
 * between, speckled inside each blotch so it reads as grime rather than paint. Uses world
 * position, so every house gets its own patches.
 */
const DIRT = {
  /** Blotches per unit — higher means smaller, more frequent patches. */
  scale: 4.5,
  /** Share of the surface left clean: raise towards 1 for fewer patches. */
  threshold: 0.68,
  /** How far a patch tints towards the wood colour at its densest (0–1). */
  strength: 0.6,
};
const toGlsl = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const dirty = (material: THREE.MeshLambertMaterial) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDirtPos;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvDirtPos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec3 vDirtPos;
        float dirtHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float dirtNoise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          vec3 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(dirtHash(i), dirtHash(i + vec3(1, 0, 0)), u.x),
              mix(dirtHash(i + vec3(0, 1, 0)), dirtHash(i + vec3(1, 1, 0)), u.x),
              u.y
            ),
            mix(
              mix(dirtHash(i + vec3(0, 0, 1)), dirtHash(i + vec3(1, 0, 1)), u.x),
              mix(dirtHash(i + vec3(0, 1, 1)), dirtHash(i + vec3(1, 1, 1)), u.x),
              u.y
            ),
            u.z
          );
        }
        float dirtFbm(vec3 p) {
          return dirtNoise(p) * 0.55 + dirtNoise(p * 2.1) * 0.3 + dirtNoise(p * 4.3) * 0.15;
        }`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          float t = ${DIRT.threshold.toFixed(2)};
          float patchy = smoothstep(t, t + 0.14, dirtFbm(vDirtPos * ${DIRT.scale.toFixed(2)}));
          float speck = dirtNoise(vDirtPos * 22.0);
          float amount = patchy * mix(0.45, 1.0, speck) * ${DIRT.strength.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, ${toGlsl(WOOD_COLOR)}, amount);
        }`,
      );
  };
  material.customProgramCacheKey = () => "favela-dirt";
  return material;
};
const HOUSE_MATERIAL = dirty(lambert("#ffffff"));

/** Button bases and the project-name frame are wood like the planks. */
const BUTTON_MATERIAL = woody(lambert(WOOD_COLOR), PLANK_GRAIN, "favela-wood-button");
/** Exact name: a prefix match would also catch the rotating "Project-name.001" panel inside it. */
const NAME_FRAME = THREE.PropertyBinding.sanitizeNodeName("Project-name");
/**
 * Brushed silver for the arrow triangles. The only physically-based material in the scene, since
 * metal needs reflections to read as metal; its environment map is generated on the GPU at mount.
 */
const SILVER_MATERIAL = new THREE.MeshStandardMaterial({
  color: "#d4d6db",
  metalness: 1,
  roughness: 0.28,
  envMapIntensity: 1.2,
});
const isArrow = (name: string) => name.startsWith("Left-btn") || name.startsWith("Right-btn");

/**
 * Stylised stone paving on the ground's top face: chunky rounded slabs in a running bond (every
 * other row shifted half a slab), each slightly different in size and tone, with a bevelled rim —
 * lit on one side, shadowed on the other — so they read as raised stones set in dark grout.
 * Drawn in the object's own XZ plane, so no UVs are needed.
 */
const TILES = {
  /** Slab size in world units. */
  size: 0.34,
  /** Grout width as a fraction of a slab. */
  grout: 0.02,
  /** Share of slabs that are rough: wobblier outline and a chipped corner (0–1). */
  rough: 0.35,
  /** Corner rounding as a fraction of a slab. */
  corner: 0.14,
  /** Width of the bevelled rim as a fraction of a slab. */
  bevel: 0.12,
  /** Warm cement-grey slabs on a creamy base, to sit with the cream/rose background. */
  color: "#bdb8ae",
  groutColor: "#efe3cf",
  crackColor: "#77726a",
  /** Share of slabs that are cracked (0–1). */
  cracked: 0.3,
  /** How much each slab's tone varies (0 = all identical). */
  variation: 0.18,
};
const tiled = (material: THREE.MeshLambertMaterial) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTilePos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTilePos = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec3 vTilePos;
        float tileHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tileNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tileHash(i), tileHash(i + vec2(1.0, 0.0)), u.x),
            mix(tileHash(i + vec2(0.0, 1.0)), tileHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        // Signed distance to a rounded rectangle: negative inside the slab.
        float slabSdf(vec2 p, vec2 halfSize, float r) {
          vec2 q = abs(p) - halfSize + r;
          return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
        }
        // The slab's actual outline: the rectangle with a bumpy edge and, for rough slabs, a
        // bite taken out of one corner.
        float slabShape(vec2 p, vec2 halfSize, float r, float seed, float wobble, float chip) {
          float d = slabSdf(p, halfSize, r);
          d += (tileNoise(p * 7.0 + seed * 37.0) - 0.5) * wobble;
          if (chip > 0.0) {
            float k = floor(fract(seed * 13.7) * 4.0);
            vec2 corner = halfSize * vec2(k < 2.0 ? 1.0 : -1.0, mod(k, 2.0) < 1.0 ? 1.0 : -1.0);
            d = max(d, chip - length(p - corner));
          }
          return d;
        }`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          vec2 p = vTilePos.xz / ${TILES.size.toFixed(3)};
          // Running bond: shift alternate rows by half a slab.
          p.x += mod(floor(p.y), 2.0) * 0.5;
          vec2 cell = floor(p);
          vec2 f = fract(p) - 0.5;
          float h = tileHash(cell);
          float h2 = tileHash(cell + 17.0);

          // Every slab differs: size, offset, a few degrees of tilt and corner rounding. Rough ones
          // also get a wobblier outline and a chipped corner.
          float rough = step(tileHash(cell + 73.0), ${TILES.rough.toFixed(3)});
          float wobble = mix(0.015, 0.08, rough);
          float tilt = (h2 - 0.5) * 0.08;
          // Shrink by what the tilt and wobble can add, so no slab pokes past its cell and gets
          // sliced off by the neighbouring one.
          float safety = abs(tilt) * 0.5 + wobble * 0.5;
          vec2 halfSize = vec2(0.5 - ${(TILES.grout / 2).toFixed(3)} - safety) - vec2(h, h2) * 0.02;
          vec2 sp = f - (vec2(h2, h) - 0.5) * 0.03;
          sp = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * sp;
          float r = ${TILES.corner.toFixed(3)} * mix(0.5, 1.7, h);
          float chip = rough * mix(0.12, 0.22, h2);
          float d = slabShape(sp, halfSize, r, h, wobble, chip);

          // Edge normal from the outline's gradient, for the bevel lighting.
          float e = 0.01;
          vec2 n = normalize(vec2(
            slabShape(sp + vec2(e, 0.0), halfSize, r, h, wobble, chip)
              - slabShape(sp - vec2(e, 0.0), halfSize, r, h, wobble, chip),
            slabShape(sp + vec2(0.0, e), halfSize, r, h, wobble, chip)
              - slabShape(sp - vec2(0.0, e), halfSize, r, h, wobble, chip)
          ) + 1e-5);
          float rim = smoothstep(-${TILES.bevel.toFixed(3)}, 0.0, d);
          float lit = dot(n, normalize(vec2(-0.7, -0.7)));
          float shade = 1.0 + rim * lit * 0.45 - rim * 0.08;

          // Per-slab tone and a soft mottled stone surface.
          shade *= 1.0 + (h - 0.5) * ${(TILES.variation * 2).toFixed(3)};
          shade *= mix(0.9, 1.06, tileNoise(p * 6.0 + h * 10.0));

          float inside = 1.0 - smoothstep(-0.01, 0.015, d);
          vec3 stone = ${toGlsl(TILES.color)} * shade;

          // Cracks on some slabs: a jagged line through the slab at a random angle, plus a
          // shorter branch off it, both fading out before they reach the rim.
          float h3 = tileHash(cell + 41.0);
          if (h3 < ${TILES.cracked.toFixed(3)}) {
            float a = h * 6.2832;
            vec2 dir = vec2(cos(a), sin(a));
            vec2 nrm = vec2(-dir.y, dir.x);
            vec2 o = (vec2(h2, h3) - 0.5) * 0.3;
            float along = dot(sp - o, dir);
            float jag = (tileNoise(vec2(along * 14.0, h * 50.0)) - 0.5) * 0.07;
            float line1 = abs(dot(sp - o, nrm) + jag);

            vec2 bdir = normalize(dir + nrm * (h2 > 0.5 ? 1.2 : -1.2));
            vec2 bn = vec2(-bdir.y, bdir.x);
            float balong = dot(sp - o, bdir);
            float bjag = (tileNoise(vec2(balong * 16.0, h2 * 50.0)) - 0.5) * 0.06;
            float line2 = abs(dot(sp - o, bn) + bjag) + step(balong, 0.0) + step(0.22, balong);

            float crack = 1.0 - smoothstep(0.006, 0.016, min(line1, line2));
            crack *= 1.0 - smoothstep(-0.1, -0.03, d);
            stone = mix(stone, ${toGlsl(TILES.crackColor)}, crack);
          }

          // The base darkens slightly right against each slab, like a contact shadow.
          vec3 grout = ${toGlsl(TILES.groutColor)} * mix(0.85, 1.0, smoothstep(0.0, 0.05, d));
          diffuseColor.rgb = mix(grout, stone, inside);
        }`,
      );
  };
  material.customProgramCacheKey = () => "favela-tiles";
  return material;
};
const TILE_MATERIAL = tiled(
  new THREE.MeshLambertMaterial({
    color: "#ffffff",
    side: THREE.DoubleSide,
    // Sits flush on the ground block; pull it forward in depth so it never flickers against it.
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
);
const GROUND_TOP = THREE.PropertyBinding.sanitizeNodeName("GroundTop");

const materialFor = (name: string) => {
  if (name === GROUND_TOP) return TILE_MATERIAL;
  if (isArrow(name)) return SILVER_MATERIAL;
  if (name.startsWith("Button") || name === NAME_FRAME) return BUTTON_MATERIAL;
  if (name.startsWith("Cube")) return HOUSE_MATERIAL;
  if (name.startsWith("Roof")) return ROOF_MATERIAL;
  if (name.startsWith("Wood-Plank")) return PLANK_MATERIAL;
  return PART_MATERIALS.find(([prefix]) => name.startsWith(prefix))?.[1] ?? MATERIAL;
};

/** Camera framing derived from the model: where to look at the top and bottom of the scroll. */
type Framing = {
  distance: number;
  startY: number;
  endY: number;
  center: THREE.Vector3;
  visibleHeight: number;
};

/** Model measurements, taken once in the model's resting pose. */
type Bounds = { all: THREE.Box3; top: THREE.Box3; markerY: number };

/** GLTFLoader strips dots from node names ("Cube.010-scroll" → "Cube010-scroll"). */
const byName = (root: THREE.Object3D, name: string) =>
  root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));

/**
 * Panels that flip around the axle drawn between two pins in the model. Both flip together when
 * either button is pressed — left one way, right the other.
 */
const FLIPPERS = [
  { parts: ["Rotating-Showcase"], pins: ["Roters", "Roters.001"] },
  // Only the inner name panel turns; "Project-name" itself is the fixed frame around it.
  { parts: ["Project-name.001"], pins: ["Roters.002", "Roters.003"] },
];
/** Each press turns the panels half a turn, so the other face comes round. */
const FLIP_STEP = Math.PI;
const BUTTONS: Record<string, -1 | 1> = {
  [THREE.PropertyBinding.sanitizeNodeName("Left-btn")]: -1,
  [THREE.PropertyBinding.sanitizeNodeName("Button")]: -1,
  [THREE.PropertyBinding.sanitizeNodeName("Right-btn")]: 1,
  [THREE.PropertyBinding.sanitizeNodeName("Button.001")]: 1,
};

type Flipper = {
  origin: THREE.Vector3;
  axis: THREE.Vector3;
  parts: { object: THREE.Object3D; position: THREE.Vector3; quaternion: THREE.Quaternion }[];
};

/** Reads the panel and its axle pins (all direct children of the model root, so same space). */
const makeFlipper = (root: THREE.Object3D, partNames: string[], pinNames: string[]): Flipper | null => {
  const [a, b] = pinNames.map((n) => byName(root, n));
  const parts = partNames.map((n) => byName(root, n)).filter((o) => o !== undefined);
  if (!a || !b || parts.length === 0) return null;
  return {
    origin: a.position.clone().add(b.position).multiplyScalar(0.5),
    axis: b.position.clone().sub(a.position).normalize(),
    parts: parts.map((object) => ({
      object,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
    })),
  };
};

const _turn = new THREE.Quaternion();
/** Pose a flipper's parts at `angle` around its axle, relative to their rest pose. */
const setFlip = ({ origin, axis, parts }: Flipper, angle: number) => {
  _turn.setFromAxisAngle(axis, angle);
  for (const { object, position, quaternion } of parts) {
    object.position.copy(position).sub(origin).applyQuaternion(_turn).add(origin);
    object.quaternion.copy(_turn).multiply(quaternion);
  }
};

/** Parts making up the project board the "view" label zooms the camera onto. */
const BOARD_PARTS = ["Project-name", "Rotating-Showcase", "Button", "Button.001"];
const BOARD_FRAME = "Project-name";
/** "view" label under the project-name frame. */
const VIEW_LABEL = { text: "view", font: "/fonts/AmaticSC-Bold.ttf", size: 0.24, gap: 0.06, color: "#2b211b" };
/** Breathing room around the board when the camera is in front of it, in world units. */
const BOARD_MARGIN = 0.35;

/** The board's resting pose in world space: what to look at, which way it faces, and where the label goes. */
type Board = {
  box: THREE.Box3;
  center: THREE.Vector3;
  /** Unit vector the board's face points along (towards the viewer). */
  normal: THREE.Vector3;
  label: { position: THREE.Vector3; quaternion: THREE.Quaternion };
};

const readBoard = (root: THREE.Object3D): Board | null => {
  const frame = byName(root, BOARD_FRAME);
  if (!frame) return null;
  const box = new THREE.Box3();
  for (const name of BOARD_PARTS) {
    const part = byName(root, name);
    if (part) box.expandByObject(part);
  }
  // The frame is a flat slab; its local Y is the face normal. Point it at the default camera.
  const normal = new THREE.Vector3(0, 1, 0)
    .applyQuaternion(frame.getWorldQuaternion(new THREE.Quaternion()))
    .normalize();
  if (normal.dot(VIEW_DIR) < 0) normal.negate();

  const frameBox = new THREE.Box3().setFromObject(frame);
  const labelPos = frameBox.getCenter(new THREE.Vector3()).addScaledVector(normal, 0.03);
  labelPos.y = frameBox.min.y - VIEW_LABEL.gap;
  return {
    box,
    center: box.getCenter(new THREE.Vector3()),
    normal,
    label: {
      position: labelPos,
      // Text faces +Z by default; turn it to face out of the board.
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal),
    },
  };
};

const useFavela = () => {
  const { scene } = useGLTF(FAVELA_URL);
  return useMemo(() => {
    const root = scene.clone(true);
    root.rotation.y = MODEL_YAW;
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.material = materialFor(obj.name);
      obj.castShadow = true;
      obj.receiveShadow = true;
    });
    root.updateMatrixWorld(true);

    const all = new THREE.Box3().setFromObject(root);
    const top = root.getObjectByName(TOP_BUILDING);
    const marker = byName(root, SPIN_MARKER);
    const bounds: Bounds = {
      all,
      top: top ? new THREE.Box3().setFromObject(top) : all,
      markerY: marker ? marker.getWorldPosition(new THREE.Vector3()).y : -Infinity,
    };
    const flippers = FLIPPERS.map((f) => makeFlipper(root, f.parts, f.pins)).filter(
      (f) => f !== null,
    );
    return { root, bounds, flippers, board: readBoard(root) };
  }, [scene]);
};

/** Width of a box measured along the screen's horizontal axis. */
const screenWidth = (box: THREE.Box3) => {
  let min = Infinity;
  let max = -Infinity;
  for (const x of [box.min.x, box.max.x])
    for (const z of [box.min.z, box.max.z]) {
      const d = x * SCREEN_RIGHT.x + z * SCREEN_RIGHT.z;
      min = Math.min(min, d);
      max = Math.max(max, d);
    }
  return max - min;
};

const frameFor = ({ all, top: topBox }: Bounds, aspect: number): Framing => {
  // Visible window: from the very top of the model down to the bottom of the top building.
  const windowTop = all.max.y + MARGIN;
  const windowBottom = topBox.min.y - MARGIN;
  // Fit the width of the top building only (as seen on screen) — on narrow screens the rest of
  // the tower may spill past the edges rather than zooming out to reveal everything.
  const width = screenWidth(topBox) + MARGIN * 2;
  const share = aspect >= 1 ? SCREEN_SHARE : 1;
  const visibleHeight = Math.max(windowTop - windowBottom, width / (aspect * share));

  const distance = visibleHeight / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const half = visibleHeight / 2;

  // Look left of the model so it lands right of centre, without pushing it off a narrow screen.
  const visibleWidth = visibleHeight * aspect;
  const shift = Math.min(visibleWidth * (SCREEN_X - 0.5), Math.max(0, (visibleWidth - width) / 2));
  const center = all.getCenter(new THREE.Vector3()).addScaledVector(SCREEN_RIGHT, -shift);
  return {
    distance,
    startY: windowTop - half,
    endY: Math.min(windowTop - half, all.min.y - MARGIN + half),
    center,
    visibleHeight,
  };
};

/** Direction the key light shines from (towards the model), front-right and high. */
const KEY_LIGHT_DIR = new THREE.Vector3(8, 20, 10).normalize();

/** Key light whose shadow frustum is fitted to the model, so shadows stay crisp at any model size. */
const KeyLight = ({ bounds }: { bounds: Bounds }) => {
  const target = useMemo(() => new THREE.Object3D(), []);
  const sphere = useMemo(() => bounds.all.getBoundingSphere(new THREE.Sphere()), [bounds]);
  const { center, radius } = sphere;
  const position = center.clone().addScaledVector(KEY_LIGHT_DIR, radius * 2);
  return (
    <>
      <primitive object={target} position={center} />
      <directionalLight
        position={position}
        target={target}
        color={LIGHT_COLOR}
        intensity={2.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        // Offsets the shadow lookup so surfaces don't shadow themselves (striped "shadow acne").
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-left={-radius}
        shadow-camera-right={radius}
        shadow-camera-top={radius}
        shadow-camera-bottom={-radius}
        shadow-camera-near={radius * 0.5}
        shadow-camera-far={radius * 3.5}
      />
    </>
  );
};

type FavelaProps = {
  progress: RefObject<number>;
  onFrame: (framing: Framing) => void;
};

const _look = new THREE.Vector3();

const Favela = ({ progress, onFrame }: FavelaProps) => {
  const { root, bounds, flippers, board } = useFavela();
  const gl = useThree((s) => s.gl);

  // Reflections for the silver arrows: a small studio-like room baked once into an env map.
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    SILVER_MATERIAL.envMap = env;
    SILVER_MATERIAL.needsUpdate = true;
    return () => {
      SILVER_MATERIAL.envMap = null;
      env.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl]);
  // Current flip angle (animated) and where the latest press is heading.
  const flip = useRef(0);
  const flipTarget = useRef(0);
  const flipAnim = useRef<AnimationPlaybackControls | null>(null);

  useEffect(
    () => () => {
      flipAnim.current?.stop();
      document.body.style.cursor = "";
    },
    [],
  );

  // Only the nearest hit counts, so a panel in front of a button doesn't press it.
  const buttonOf = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    e.intersections[0]?.object === e.object ? BUTTONS[e.object.name] : undefined;
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const dir = buttonOf(e);
    if (!dir) return;
    e.stopPropagation();
    flipTarget.current += dir * FLIP_STEP;
    flipAnim.current?.stop();
    flipAnim.current = animate(flip.current, flipTarget.current, {
      type: "spring",
      stiffness: 140,
      damping: 16,
      onUpdate: (v) => (flip.current = v),
    });
  };
  const onPointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (buttonOf(e)) document.body.style.cursor = "pointer";
  };
  const onPointerOut = () => (document.body.style.cursor = "");
  const aspect = useThree((s) => s.size.width / s.size.height);
  const framing = useMemo(() => frameFor(bounds, aspect), [bounds, aspect]);

  // Board focus: 0 = normal scroll view, 1 = camera square-on in front of the project board.
  const focus = useRef(0);
  const focused = useRef(false);
  const focusAnim = useRef<AnimationPlaybackControls | null>(null);
  const focusPose = useMemo(() => {
    if (!board) return null;
    const size = board.box.getSize(new THREE.Vector3());
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const width = Math.max(size.x, size.z);
    const distance = Math.max(
      (size.y / 2 + BOARD_MARGIN) / tan,
      (width / 2 + BOARD_MARGIN) / (tan * aspect),
    );
    return { position: board.center.clone().addScaledVector(board.normal, distance), lookAt: board.center };
  }, [board, aspect]);

  const setFocused = (on: boolean) => {
    if (focused.current === on) return;
    focused.current = on;
    focusAnim.current?.stop();
    focusAnim.current = animate(focus.current, on ? 1 : 0, {
      duration: 1.1,
      ease: [0.65, 0, 0.35, 1],
      onUpdate: (v) => (focus.current = v),
    });
  };

  // Esc leaves the board first; only a second Esc reaches the overlay's own close handler.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !focused.current) return;
      e.stopPropagation();
      setFocused(false);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      focusAnim.current?.stop();
    };
  }, []);
  const spinner = useRef<THREE.Group>(null);
  const target = useRef(new THREE.Vector3());
  const placed = useRef(false);
  // Pivot on the tower's own vertical axis so it turns in place.
  const axis = bounds.all.getCenter(new THREE.Vector3());

  useEffect(() => onFrame(framing), [framing, onFrame]);

  useFrame(({ camera }, delta) => {
    const y = THREE.MathUtils.lerp(framing.startY, framing.endY, progress.current ?? 0);
    const goal = new THREE.Vector3(framing.center.x, y, framing.center.z);
    if (placed.current) target.current.lerp(goal, 1 - Math.exp(-10 * delta));
    else {
      target.current.copy(goal);
      placed.current = true;
    }
    camera.position.copy(target.current).addScaledVector(VIEW_DIR, framing.distance);
    _look.copy(target.current);
    if (focusPose && focus.current > 0) {
      camera.position.lerp(focusPose.position, focus.current);
      _look.lerp(focusPose.lookAt, focus.current);
    }
    camera.lookAt(_look);

    // Spin follows the (smoothed) camera: none until the marker reaches mid-screen, full at the end.
    const spinStart = Math.min(bounds.markerY, framing.startY);
    const range = spinStart - framing.endY;
    const t = range > 0 ? THREE.MathUtils.clamp((spinStart - target.current.y) / range, 0, 1) : 0;
    if (spinner.current) spinner.current.rotation.y = SPIN * t;

    for (const f of flippers) setFlip(f, flip.current);
  });

  return (
    <>
      <KeyLight bounds={bounds} />
      <group ref={spinner} position={[axis.x, 0, axis.z]}>
        <group position={[-axis.x, 0, -axis.z]}>
          <primitive
            object={root}
            onClick={onClick}
            onPointerOver={onPointerOver}
            onPointerOut={onPointerOut}
          />
          {board && (
            <Text
              font={VIEW_LABEL.font}
              fontSize={VIEW_LABEL.size}
              color={VIEW_LABEL.color}
              anchorX="center"
              anchorY="top"
              position={board.label.position}
              quaternion={board.label.quaternion}
              onClick={(e) => {
                e.stopPropagation();
                setFocused(true);
              }}
              onPointerOver={() => (document.body.style.cursor = "pointer")}
              onPointerOut={onPointerOut}
            >
              {VIEW_LABEL.text}
            </Text>
          )}
        </group>
      </group>
    </>
  );
};

/** Fractal noise tile for film grain: greyscale centred on mid-grey with extra contrast, so
 * overlay-blending it lightens and darkens evenly. Generated by the browser from an inline SVG. */
const NOISE_URL = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/><feComponentTransfer><feFuncR type='linear' slope='2' intercept='-0.5'/><feFuncG type='linear' slope='2' intercept='-0.5'/><feFuncB type='linear' slope='2' intercept='-0.5'/></feComponentTransfer></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`,
)}")`;

/**
 * Print-like texture over the whole view: film grain plus a faint dot screen. Overlay/soft-light
 * blending shifts the brightness of whatever colour is underneath (darker maroon, lighter cream…)
 * rather than laying grey specks on top. Pure CSS over the canvas, so it costs nothing per frame.
 */
const Grain = () => (
  <div aria-hidden className="pointer-events-none absolute inset-0">
    <div
      className="absolute inset-0 opacity-45 mix-blend-overlay"
      style={{ backgroundImage: NOISE_URL, backgroundSize: "160px 160px" }}
    />
    <div
      className="absolute inset-0 opacity-40 mix-blend-soft-light"
      style={{
        backgroundImage: "radial-gradient(rgba(0, 0, 0, 0.35) 0.7px, transparent 1.1px)",
        backgroundSize: "4px 4px",
      }}
    />
  </div>
);

const FavelaScene = () => {
  const scroller = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ container: scroller });
  const cloudsY = useTransform(scrollYProgress, [0, 1], ["0%", "-50%"]);
  const progress = useRef(0);
  // Scroll length, in viewport heights, so one scrolled pixel pans the camera by one on-screen pixel.
  const [pages, setPages] = useState(1);

  const onFrame = useMemo(
    () => (f: Framing) => setPages(1 + Math.abs(f.startY - f.endY) / f.visibleHeight),
    [],
  );

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    progress.current = max > 0 ? el.scrollTop / max : 0;
  };

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      data-lenis-prevent
      className="absolute inset-0 overflow-y-auto overscroll-contain"
    >
      <div className="relative" style={{ height: `${pages * 100}dvh` }}>
        <div className="sticky top-0 h-dvh w-full overflow-hidden">
          {/* Sky lives in here, behind the transparent canvas, so the grain on top blends with it
              exactly as it does with the model (the sticky box is its own blending group). */}
          <SketchSkyBackdrop className="absolute inset-0 h-full w-full" />
          {/* Clouds drift up one screen over the whole scroll — slower than the tower, so they
              read as further away. */}
          <motion.div className="absolute inset-x-0 top-0 h-[200%]" style={{ y: cloudsY }}>
            <SketchSkyClouds className="h-full w-full" />
          </motion.div>
          {/* Mid quality: native resolution (capped on retina), antialiasing and soft shadows. */}
          <Canvas
            shadows
            dpr={RENDER_SCALE}
            gl={{ antialias: true }}
            camera={{ fov: FOV, near: 0.1, far: 500 }}
          >
            {/* Ambient fill and a rim from behind; the shadow-casting key light lives with the model. */}
            <hemisphereLight args={[HEMI_SKY, HEMI_GROUND, 1.5]} />
            <directionalLight position={[-10, 6, -8]} color={LIGHT_COLOR} intensity={0.8} />
            <Suspense fallback={null}>
              <Favela progress={progress} onFrame={onFrame} />
            </Suspense>
          </Canvas>
          <Grain />
        </div>
      </div>
    </div>
  );
};

useGLTF.preload(FAVELA_URL);

export default FavelaScene;
