"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Text, useGLTF, useProgress } from "@react-three/drei";
import { SketchSkyBackdrop } from "@/components/ui/SketchSky";
import SkyClouds from "@/components/three/SkyClouds";
import { createChariotWheel } from "@/components/three/chariotWheel";
import { createBullHorn } from "@/components/three/bullHorn";
import { createHangingCloth } from "@/components/three/hangingCloth";
import { indianPillarGeometry } from "@/components/three/indianPillar";
import { giantPillarGeometry } from "@/components/three/giantPillar";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { animate, motion, useReducedMotion, type AnimationPlaybackControls } from "motion/react";
import SunLoader from "@/components/ui/SunLoader";
import PortalReveal from "@/components/ui/PortalReveal";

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
/** Extra camera zoom on top of the fitted framing on landscape screens (1 = fitted, 1.2 = 20% closer). */
const ZOOM = 1.2;
/**
 * Same for portrait screens (phones), on top of fitting the whole tower edge to edge. The left
 * side stays pinned to the screen's left edge, so zooming in only crops the right side.
 */
const MOBILE_ZOOM = 1.6;
/** Sky left between the tower's left side and the screen's left edge on portrait screens, in world units. */
const MOBILE_LEFT_GAP = 0.15;

/**
 * Evening light, picking up the red-orange sky: a warm peach key light, an orange rim from the
 * low sun behind, and an orange ambient from above with a deep brown bounce from below.
 */
const LIGHT_COLOR = "#ffd6b0";
const RIM_COLOR = "#ff9a5c";
const HEMI_SKY = "#f0a070";
const HEMI_GROUND = "#8a5a3c";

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
/** Light wood for the interests drum's frames, against the darker rotor and rods. */
const LIGHT_WOOD_MATERIAL = woody(lambert("#c9a273"), WOOD_GRAIN, "favela-wood-light");
/**
 * The Blender "Wheel" discs are placeholders: each is swapped for a modelled chariot wheel of the
 * same size, position and turn. Golden-brown wood, grained like the roofs, with darker wooden bands and brass fittings.
 */
const WHEEL = "Wheel";
const WHEEL_COLOR = "#b07c3a";
const WHEEL_MATERIALS = {
  wood: woody(lambert(WHEEL_COLOR), WOOD_GRAIN, "favela-wood-wheel"),
  // Tyre and hub collars in the darker roof wood: frames the golden rim and ties in with the roofs.
  band: ROOF_MATERIAL,
  brass: lambert("#c9a14a"),
};
/**
 * Replace the top placeholder wheel ("Wheel") with a chariot wheel, matching its radius (axle along
 * local Y). Any other "Wheel…" discs are dropped, not rendered.
 */
const placeChariotWheels = (root: THREE.Object3D) => {
  const placeholders: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name.startsWith(WHEEL)) placeholders.push(obj);
  });
  for (const disc of placeholders) {
    if (disc.name !== WHEEL) {
      disc.removeFromParent();
      continue;
    }
    disc.geometry.computeBoundingBox();
    const size = disc.geometry.boundingBox!.getSize(new THREE.Vector3());
    const wheel = createChariotWheel(WHEEL_MATERIALS);
    wheel.name = disc.name;
    wheel.position.copy(disc.position);
    wheel.quaternion.copy(disc.quaternion);
    wheel.scale.copy(disc.scale).multiplyScalar(Math.max(size.x, size.z) / 2);
    disc.parent?.add(wheel);
    disc.removeFromParent();
  }
};

/**
 * Big decorated bull horns bursting out of the ground block, one from each of its four corners,
 * sweeping outwards along the diagonal and up: house-white with gold tip caps and bands. Their roots sit inside the block, so they seem to grow out of it.
 */
const GROUND = "Ground";
/** Horn roots: how far below the block's top, and how far in from each corner (per axis); the
 * corners are rounded, so the roots start well inside them. */
const HORN_DEPTH = 0.35;
const HORN_INSET = 0.45;
const HORN_SCALE = 1;
const addBullHorns = (root: THREE.Object3D) => {
  const ground = byName(root, GROUND);
  if (!(ground instanceof THREE.Mesh)) return;
  ground.geometry.computeBoundingBox();
  const box = ground.geometry.boundingBox!;
  // The block's top face is at local y = 0 and its sides lean in below that.
  const y = ground.position.y - HORN_DEPTH;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = (sx > 0 ? box.max.x : box.min.x) - sx * HORN_INSET;
      const z = (sz > 0 ? box.max.z : box.min.z) - sz * HORN_INSET;
      // Body in the houses' white with dirt (double-sided), fittings in gold.
      const horn = createBullHorn({ body: HOUSE_MATERIAL, gold: GOLD_MATERIAL });
      horn.name = "Bull-horn";
      horn.position.set(ground.position.x + x, y, ground.position.z + z);
      // The horn grows along its local +X; turn that onto the outward diagonal (sx, sz).
      horn.rotation.y = Math.atan2(-sz, sx);
      horn.scale.setScalar(HORN_SCALE);
      root.add(horn);
    }
};

/**
 * A red cloth with a gold sun, tied between the two gopurams on the lever house's roof edge facing the
 * viewer's left, blown out towards the left of the screen.
 */
const CLOTH_KNOTS = ["Gopuram", "Gopuram.003"];
const CLOTH_ROOF = "Roof.003";
/** Knots sit this far above each gopuram's origin, just under its finial tip. */
const CLOTH_KNOT_HEIGHT = 0.1;
const CLOTH_LENGTH = 7;
const addHangingCloth = (root: THREE.Object3D) => {
  const [a, b] = CLOTH_KNOTS.map((n) => byName(root, n));
  const roof = byName(root, CLOTH_ROOF);
  if (!a || !b || !roof) return null;
  // Model space (the root carries the model's yaw), so the cloth turns with the tower.
  const local = (o: THREE.Object3D) =>
    root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const ka = local(a).setY(local(a).y + CLOTH_KNOT_HEIGHT);
  const kb = local(b).setY(local(b).y + CLOTH_KNOT_HEIGHT);
  // The wind blows it away from the roof, square to the line between the knots.
  const across = new THREE.Vector3().subVectors(kb, ka).setY(0).normalize();
  const out = new THREE.Vector3()
    .addVectors(ka, kb)
    .multiplyScalar(0.5)
    .sub(local(roof))
    .setY(0);
  out.addScaledVector(across, -out.dot(across)).normalize();
  const cloth = createHangingCloth({ a: ka, b: kb, out, length: CLOTH_LENGTH });
  cloth.mesh.name = "Hanging-cloth";
  root.add(cloth.mesh);
  return cloth;
};

/**
 * The Blender "Cylinder" legs ("Cylinder", "Cylinder.001", …) are swapped for carved Indian
 * temple pillars of the same radius and height, white like the houses with green moss.
 */
const PILLAR = "Cylinder";
/** The two "Big Pillar" cylinders under the tower become giant temple-hall pillars, in the houses' white. */
const BIG_PILLAR = "Big_Pillar";
const carvePillars = (root: THREE.Object3D) => {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name.startsWith(BIG_PILLAR)) {
      obj.geometry.computeBoundingBox();
      obj.geometry = giantPillarGeometry(obj.geometry.boundingBox!);
      obj.material = BIG_PILLAR_MATERIAL;
      return;
    }
    if (!obj.name.startsWith(PILLAR)) return;
    obj.geometry.computeBoundingBox();
    obj.geometry = indianPillarGeometry(obj.geometry.boundingBox!);
    obj.material = PILLAR_MATERIAL;
  });
};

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
/** Faint, soft orange stains, larger than the dirt and laid under it. */
const ORANGE_STAIN = {
  color: "#e89a62",
  /** Stains per unit — lower means bigger, fewer patches. */
  scale: 2.2,
  /** Share of the surface left unstained. */
  threshold: 0.6,
  /** How far a stain tints towards orange at its densest (0–1): kept light. */
  strength: 0.35,
};
/**
 * Green moss on the pillars: speckled patches, heavier on ledges and tops that face the sky, laid
 * over the dirt.
 */
const MOSS = {
  dark: "#4f6b2a",
  light: "#86a24a",
  /** Patches per unit. */
  scale: 6,
  /** Share of the surface left bare on vertical faces; upward faces drop this by `ledge`. */
  threshold: 0.58,
  ledge: 0.25,
  /** How far a patch tints towards green at its densest (0–1). */
  strength: 0.85,
};
const toGlsl = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const MOSS_GLSL = /* glsl */ `
          float up = clamp(normalize(vDirtNormal).y, 0.0, 1.0);
          float mt = ${MOSS.threshold.toFixed(2)} - up * ${MOSS.ledge.toFixed(2)};
          float moss = smoothstep(mt, mt + 0.12, dirtFbm(vDirtPos * ${MOSS.scale.toFixed(2)} + 41.7));
          float clump = dirtNoise(vDirtPos * 30.0);
          vec3 green = mix(${toGlsl(MOSS.dark)}, ${toGlsl(MOSS.light)}, clump);
          diffuseColor.rgb = mix(diffuseColor.rgb, green, moss * mix(0.55, 1.0, clump) * ${MOSS.strength.toFixed(2)});`;
/**
 * Below the tower the big pillars dissolve into an ordered (Bayer) dither between these world
 * heights, and the scroll stops there: the pillars plainly carry on down, but the way is barred.
 */
const DITHER = { top: -0.6, bottom: -4.2 };
/** Size of a dither cell, in screen pixels. */
const DITHER_PIXEL = 3;
const DITHER_GLSL = /* glsl */ `
  float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
  float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }`;

const dirty = (
  material: THREE.MeshLambertMaterial,
  { mossy = false, dither = false }: { mossy?: boolean; dither?: boolean } = {},
) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDirtPos;\nvarying vec3 vDirtNormal;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvDirtPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDirtNormal = normalize(mat3(modelMatrix) * objectNormal);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec3 vDirtPos;
        varying vec3 vDirtNormal;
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
        }
        ${dither ? DITHER_GLSL : ""}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        ${
          dither
            ? `{
          // Fade out downwards through the dither: fewer and fewer pixels survive.
          float keep = smoothstep(${DITHER.bottom.toFixed(2)}, ${DITHER.top.toFixed(2)}, vDirtPos.y);
          if (keep <= bayer8(gl_FragCoord.xy / ${DITHER_PIXEL.toFixed(1)})) discard;
        }`
            : ""
        }
        {
          // Orange stains first, so the brown dirt can sit on top of them.
          float st = ${ORANGE_STAIN.threshold.toFixed(2)};
          float stain = smoothstep(st, st + 0.2, dirtFbm(vDirtPos * ${ORANGE_STAIN.scale.toFixed(2)} + 17.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, ${toGlsl(ORANGE_STAIN.color)}, stain * ${ORANGE_STAIN.strength.toFixed(2)});

          float t = ${DIRT.threshold.toFixed(2)};
          float patchy = smoothstep(t, t + 0.14, dirtFbm(vDirtPos * ${DIRT.scale.toFixed(2)}));
          float speck = dirtNoise(vDirtPos * 22.0);
          float amount = patchy * mix(0.45, 1.0, speck) * ${DIRT.strength.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, ${toGlsl(WOOD_COLOR)}, amount);
          ${mossy ? MOSS_GLSL : ""}
        }`,
      );
  };
  material.customProgramCacheKey = () =>
    `favela-dirt${mossy ? "-moss" : ""}${dither ? "-dither" : ""}`;
  return material;
};
const HOUSE_MATERIAL = dirty(lambert("#ffffff"));
/** Carved pillars match the houses (white with dirt), plus green moss. */
const PILLAR_MATERIAL = dirty(lambert("#ffffff"), { mossy: true });
/** The houses' white with dirt, dithering away towards the bottom. */
const BIG_PILLAR_MATERIAL = dirty(lambert("#ffffff"), { dither: true });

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
/** Polished gold for the horn caps and bands; shares the silver's reflection map. */
const GOLD_MATERIAL = new THREE.MeshStandardMaterial({
  color: "#e0b04a",
  metalness: 1,
  roughness: 0.3,
  envMapIntensity: 1.3,
  side: THREE.DoubleSide,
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
  /** Warm sandstone slabs in light sand grout, with brown cracks, to sit with the red-orange evening. */
  color: "#c49a74",
  groutColor: "#ead0ad",
  crackColor: "#6e4630",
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
  if (DRUM_WOOD.has(name)) return ROOF_MATERIAL;
  // Brass lever (like the wheel's fittings) in a dark wooden socket.
  if (name === LEVER) return WHEEL_MATERIALS.brass;
  if (LEVER_HANDLES.has(name)) return ROOF_MATERIAL;
  if (name.startsWith("Frame")) return LIGHT_WOOD_MATERIAL;
  if (name === ABOUT_BOARD) return ROOF_MATERIAL;
  if (name === GROUND_TOP) return TILE_MATERIAL;
  if (isArrow(name)) return SILVER_MATERIAL;
  // Gopurams are wood, grained like the roofs.
  if (name.startsWith("Gopuram")) return ROOF_MATERIAL;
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
  /** How far the camera slides screen-right over the spin, keeping the tower's left side pinned. */
  leftDrift: number;
};

/** Model measurements, taken once in the model's resting pose. */
type Bounds = {
  all: THREE.Box3;
  top: THREE.Box3;
  markerY: number;
  /** Widest the whole tower (horns included) gets on screen at any point of its spin. */
  fullWidth: number;
  /** How far the tower reaches to screen-left of its spin axis before and after its spin (negative). */
  leftStart: number;
  leftEnd: number;
};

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

/**
 * Interests drum: four framed faces on a rotor whose axle is the rotor's local Y. Pulling the
 * lever swings it down about its pivot (the lever's origin, axle along its local Z) and back up;
 * at the bottom of the swing the drum turns a quarter, bringing the next face round.
 */
const LEVER = "Lever";
/** Clicking the lever or its socket pulls it (the lever alone is a small target). */
const LEVER_HANDLES = new Set([LEVER, THREE.PropertyBinding.sanitizeNodeName("Lever_Socket")]);
const DRUM_ROTOR = "Rotor";
const DRUM_PARTS = [
  "Rotor",
  "Frame",
  "Frame.001",
  "Frame.002",
  "Frame.003",
  "Screen",
  "Support Rods.001",
  "Support Rods.002",
];
/** Drum parts in the darker roof wood (the frames get light wood). Only the capital-R rods: the
 * lower-case "Support rods" belong to the project board. */
const DRUM_WOOD = new Set(
  ["Rotor", "Support Rods.001", "Support Rods.002"].map((n) => THREE.PropertyBinding.sanitizeNodeName(n)),
);
/** How far the lever swings down from rest (radians; negative tips it down and out). */
const LEVER_SWING = -1.45;
/** Each pull turns the drum a quarter. */
const DRUM_STEP = Math.PI / 2;

/** A flipper turning `partNames` about `pivot`'s origin and its local `axis`. */
const makePivot = (
  root: THREE.Object3D,
  partNames: string[],
  pivotName: string,
  axis: THREE.Vector3,
): Flipper | null => {
  const pivot = byName(root, pivotName);
  const parts = partNames.map((n) => byName(root, n)).filter((o) => o !== undefined);
  if (!pivot || parts.length === 0) return null;
  return {
    origin: pivot.position.clone(),
    axis: axis.clone().applyQuaternion(pivot.quaternion).normalize(),
    parts: parts.map((object) => ({
      object,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
    })),
  };
};

/** Parts making up the project board the "view" label zooms the camera onto. */
const BOARD_PARTS = ["Project-name", "Rotating-Showcase", "Button", "Button.001"];
const BOARD_FRAME = "Project-name";
/** "view" label under the project-name frame. */
const VIEW_LABEL = { text: "view", font: "/fonts/AmaticSC-Bold.ttf", size: 0.24, gap: 0.06, color: "#2b211b" };
/** Breathing room around the board when the camera is in front of it, in world units. */
const BOARD_MARGIN = 0.35;

/**
 * The "About Me" board: a wooden slab split into three sections by thin dividers, one word in white
 * on each, top to bottom. Its long side is local X (local -X points up), its face normal local ±Y,
 * and the sections span these local X ranges in the Blender mesh.
 */
const ABOUT_BOARD = THREE.PropertyBinding.sanitizeNodeName("About Me");
const ABOUT_WORDS: { text: string; size: number; from: number; to: number }[] = [
  { text: "22", size: 0.3, from: -0.747, to: -0.364 },
  { text: "Engineer", size: 0.22, from: -0.264, to: 0.266 },
  { text: "Designer", size: 0.22, from: 0.366, to: 0.747 },
];
const ABOUT_TEXT = { font: VIEW_LABEL.font, color: "#ffffff" };
/** Board thickness (local Y from -0.05 to 0), plus a hair so the text sits just off each face. */
const ABOUT_FACES = { front: 0.002, back: -0.052 };

type AboutLabel = { key: string; text: string; size: number; position: THREE.Vector3; quaternion: THREE.Quaternion };

/** World poses for the words on both faces of the About Me board. */
const readAboutLabels = (root: THREE.Object3D): AboutLabel[] => {
  const board = byName(root, ABOUT_BOARD);
  if (!board) return [];
  // Text lies in its own XY plane facing +Z. On the front (+Y) face its right is local -Z and its
  // up local -X; on the back (-Y) face its right is local +Z.
  const front = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0),
  );
  const back = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, -1, 0),
  );
  const labels: AboutLabel[] = [];
  for (const [side, basis, y] of [
    ["front", front, ABOUT_FACES.front],
    ["back", back, ABOUT_FACES.back],
  ] as const) {
    for (const word of ABOUT_WORDS) {
      const local = basis.clone().setPosition((word.from + word.to) / 2, y, 0);
      const world = board.matrixWorld.clone().multiply(local);
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      world.decompose(position, quaternion, new THREE.Vector3());
      labels.push({ key: `${side}-${word.text}`, text: word.text, size: word.size, position, quaternion });
    }
  }
  return labels;
};

/** The board's resting pose in world space: what to look at, which way it faces, and where the label goes. */
type Board = {
  box: THREE.Box3;
  center: THREE.Vector3;
  /** Unit vector the board's face points along (towards the viewer). */
  normal: THREE.Vector3;
  label: { position: THREE.Vector3; quaternion: THREE.Quaternion };
};

/**
 * Things the "view" labels zoom onto. `parts` are framed by the camera, `face` is a flat slab whose
 * local Y is the face normal, and the label sits under the box of `labelUnder`.
 */
const FOCUS_TARGETS: { parts: string[]; face: string; labelUnder: string[] }[] = [
  { parts: BOARD_PARTS, face: BOARD_FRAME, labelUnder: [BOARD_FRAME] },
  // Interests drum, framed with its lever so the lever stays in shot.
  {
    parts: [...DRUM_PARTS, LEVER, "Lever_Socket"],
    face: "Screen",
    labelUnder: ["Frame", "Frame.001", "Frame.002", "Frame.003"],
  },
];

const boxOf = (root: THREE.Object3D, names: string[]) => {
  const box = new THREE.Box3();
  for (const name of names) {
    const part = byName(root, name);
    if (part) box.expandByObject(part);
  }
  return box;
};

const readBoard = (
  root: THREE.Object3D,
  { parts, face, labelUnder }: (typeof FOCUS_TARGETS)[number],
): Board | null => {
  const slab = byName(root, face);
  if (!slab) return null;
  const box = boxOf(root, parts);
  // The face is a flat slab; its local Y is the face normal. Point it at the default camera.
  const normal = new THREE.Vector3(0, 1, 0)
    .applyQuaternion(slab.getWorldQuaternion(new THREE.Quaternion()))
    .normalize();
  if (normal.dot(VIEW_DIR) < 0) normal.negate();

  const under = boxOf(root, labelUnder);
  const labelPos = under.getCenter(new THREE.Vector3());
  // Centred just below what it sits under, a hair out of its middle towards the viewer.
  labelPos.addScaledVector(normal, 0.03);
  labelPos.y = under.min.y - VIEW_LABEL.gap;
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
    placeChariotWheels(root);
    carvePillars(root);
    root.updateMatrixWorld(true);

    const all = new THREE.Box3().setFromObject(root);
    const top = root.getObjectByName(TOP_BUILDING);
    const marker = byName(root, SPIN_MARKER);
    // After measuring, so the horns don't change the camera framing.
    addBullHorns(root);
    root.updateMatrixWorld(true);
    const bounds: Bounds = {
      all,
      top: top ? new THREE.Box3().setFromObject(top) : all,
      markerY: marker ? marker.getWorldPosition(new THREE.Vector3()).y : -Infinity,
      // Portrait screens fit this instead, so nothing spills off the sides.
      ...spunExtent(root, all.getCenter(new THREE.Vector3())),
    };
    // After measuring too: it's meant to run off the screen's left edge.
    const cloth = addHangingCloth(root);
    const flippers = FLIPPERS.map((f) => makeFlipper(root, f.parts, f.pins)).filter(
      (f) => f !== null,
    );
    const lever = makePivot(root, [LEVER], LEVER, new THREE.Vector3(0, 0, 1));
    const drum = makePivot(root, DRUM_PARTS, DRUM_ROTOR, new THREE.Vector3(0, 1, 0));
    const boards = FOCUS_TARGETS.map((t) => readBoard(root, t)).filter((b) => b !== null);
    return { root, bounds, flippers, lever, drum, boards, cloth, about: readAboutLabels(root) };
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

/**
 * Widest on-screen width of the model's actual geometry as the tower spins from 0 to SPIN about
 * the vertical axis through `pivot`. Uses vertices rather than a bounding box, which on the yawed
 * model would be nearly twice as wide as the real thing.
 */
const spunExtent = (root: THREE.Object3D, pivot: THREE.Vector3) => {
  const xz: number[] = [];
  const v = new THREE.Vector3();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const pos = obj.geometry.getAttribute("position");
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      xz.push(v.x - pivot.x, v.z - pivot.z);
    }
  });
  let widest = 0;
  let leftStart = 0;
  let leftEnd = 0;
  const steps = 8;
  for (let s = 0; s <= steps; s++) {
    const a = (SPIN * s) / steps;
    // Screen-right after turning the model by `a` (same sense as Object3D.rotation.y).
    const rx = SCREEN_RIGHT.x * Math.cos(a) - SCREEN_RIGHT.z * Math.sin(a);
    const rz = SCREEN_RIGHT.x * Math.sin(a) + SCREEN_RIGHT.z * Math.cos(a);
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < xz.length; i += 2) {
      const d = xz[i] * rx + xz[i + 1] * rz;
      if (d < min) min = d;
      if (d > max) max = d;
    }
    widest = Math.max(widest, max - min);
    if (s === 0) leftStart = min;
    if (s === steps) leftEnd = min;
  }
  return { fullWidth: widest, leftStart, leftEnd };
};

const frameFor = (
  { all, top: topBox, fullWidth, leftStart, leftEnd }: Bounds,
  aspect: number,
): Framing => {
  // Visible window: from the very top of the model down to the bottom of the top building.
  const windowTop = all.max.y + MARGIN;
  const windowBottom = topBox.min.y - MARGIN;
  // Landscape: fit the top building to a share of the screen width. Portrait: fit the whole tower
  // edge to edge, so phones see every side of it rather than a zoomed-in slice.
  const landscape = aspect >= 1;
  const width = (landscape ? screenWidth(topBox) : fullWidth) + MARGIN * 2;
  const share = landscape ? SCREEN_SHARE : 1;
  const visibleHeight =
    Math.max(windowTop - windowBottom, width / (aspect * share)) / (landscape ? ZOOM : MOBILE_ZOOM);

  const distance = visibleHeight / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const half = visibleHeight / 2;

  // Look left of the model so it lands right of centre, without pushing it off a narrow screen.
  const visibleWidth = visibleHeight * aspect;
  // Portrait: pin the tower's left side to the screen's left edge; the zoom crops the right.
  const shift = landscape
    ? Math.min(visibleWidth * (SCREEN_X - 0.5), Math.max(0, (visibleWidth - width) / 2))
    : -(leftStart - MOBILE_LEFT_GAP + visibleWidth / 2);
  const center = all.getCenter(new THREE.Vector3()).addScaledVector(SCREEN_RIGHT, -shift);
  // When the whole tower fits on screen (narrow phones), centre it rather than pinning it to the top.
  const fits = visibleHeight >= all.max.y - all.min.y + MARGIN * 2;
  const middle = (all.max.y + all.min.y) / 2;
  return {
    distance,
    startY: fits ? middle : windowTop - half,
    // The scroll ends with the screen's bottom edge just past where the big pillars have dithered away.
    endY: fits ? middle : Math.min(windowTop - half, Math.max(all.min.y - MARGIN, DITHER.bottom - 0.3) + half),
    center,
    visibleHeight,
    leftDrift: landscape ? 0 : leftEnd - leftStart,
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
  /** Called every frame with the smoothed scroll progress, so DOM layers can move in lockstep. */
  onSmoothProgress: (progress: number) => void;
  /** Called once the model has actually been drawn, so the loading screen can go. */
  onReady: () => void;
};

/** How quickly the view catches up with the scrollbar (per second); higher = snappier. */
const SCROLL_DAMPING = 9;

const _look = new THREE.Vector3();

/** Frames drawn after compiling before the model counts as on screen (textures upload on first use). */
const READY_FRAMES = 3;

const Favela = ({ progress, onFrame, onSmoothProgress, onReady }: FavelaProps) => {
  const { root, bounds, flippers, lever, drum, boards, cloth, about } = useFavela();
  const gl = useThree((s) => s.gl);

  // Reflections for the silver arrows: a small studio-like room baked once into an env map.
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    SILVER_MATERIAL.envMap = env;
    SILVER_MATERIAL.needsUpdate = true;
    GOLD_MATERIAL.envMap = env;
    GOLD_MATERIAL.needsUpdate = true;
    return () => {
      SILVER_MATERIAL.envMap = null;
      GOLD_MATERIAL.envMap = null;
      env.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl]);
  // Current flip angle (animated) and where the latest press is heading.
  const flip = useRef(0);
  const flipTarget = useRef(0);
  const flipAnim = useRef<AnimationPlaybackControls | null>(null);

  // Lever swing (0 = rest) and drum turn (animated, and where the latest pull is heading).
  const leverAngle = useRef(0);
  const leverAnim = useRef<AnimationPlaybackControls | null>(null);
  const drumAngle = useRef(0);
  const drumTarget = useRef(0);
  const drumAnim = useRef<AnimationPlaybackControls | null>(null);

  useEffect(
    () => () => {
      flipAnim.current?.stop();
      leverAnim.current?.stop();
      drumAnim.current?.stop();
      document.body.style.cursor = "";
    },
    [],
  );

  const leverHit = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    e.intersections[0]?.object === e.object && LEVER_HANDLES.has(e.object.name);
  /** Swing the lever down; at the bottom turn the drum a quarter and let the lever spring back. */
  const pullLever = () => {
    leverAnim.current?.stop();
    leverAnim.current = animate(leverAngle.current, LEVER_SWING, {
      duration: 0.28,
      ease: [0.5, 0, 0.75, 0],
      onUpdate: (v) => (leverAngle.current = v),
      onComplete: () => {
        drumTarget.current += DRUM_STEP;
        drumAnim.current?.stop();
        drumAnim.current = animate(drumAngle.current, drumTarget.current, {
          type: "spring",
          stiffness: 120,
          damping: 14,
          onUpdate: (v) => (drumAngle.current = v),
        });
        leverAnim.current = animate(leverAngle.current, 0, {
          type: "spring",
          stiffness: 170,
          damping: 13,
          onUpdate: (v) => (leverAngle.current = v),
        });
      },
    });
  };

  // Only the nearest hit counts, so a panel in front of a button doesn't press it.
  const buttonOf = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    e.intersections[0]?.object === e.object ? BUTTONS[e.object.name] : undefined;
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (leverHit(e)) {
      e.stopPropagation();
      pullLever();
      return;
    }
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
    // Also runs on pointer move (moving between parts of the model fires no new "over"), and once
    // per object under the pointer, so judge by the nearest hit only and stop there. If the nearest
    // thing isn't part of the model (a "view" label), leave the cursor to it.
    const nearest = e.intersections[0]?.object;
    if (nearest !== e.object) return;
    e.stopPropagation();
    document.body.style.cursor = BUTTONS[nearest.name] || LEVER_HANDLES.has(nearest.name) ? "pointer" : "";
  };
  const onPointerOut = () => (document.body.style.cursor = "");
  const aspect = useThree((s) => s.size.width / s.size.height);
  const framing = useMemo(() => frameFor(bounds, aspect), [bounds, aspect]);

  // Board focus: 0 = normal scroll view, 1 = camera square-on in front of the chosen board.
  const focus = useRef(0);
  const focused = useRef(false);
  /** Which board the camera is heading to (or last left); kept while easing back out. */
  const focusIndex = useRef(0);
  const focusAnim = useRef<AnimationPlaybackControls | null>(null);
  const focusPoses = useMemo(
    () =>
      boards.map((board) => {
        const size = board.box.getSize(new THREE.Vector3());
        const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
        const width = Math.max(size.x, size.z);
        const distance = Math.max(
          (size.y / 2 + BOARD_MARGIN) / tan,
          (width / 2 + BOARD_MARGIN) / (tan * aspect),
        );
        return { position: board.center.clone().addScaledVector(board.normal, distance), lookAt: board.center };
      }),
    [boards, aspect],
  );

  /** Fly to board `index`, or back to the scroll view with `null`. */
  const setFocused = (index: number | null) => {
    const on = index !== null;
    if (on && focused.current && index === focusIndex.current) return;
    if (!on && !focused.current) return;
    if (on) focusIndex.current = index;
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
      setFocused(null);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      focusAnim.current?.stop();
    };
  }, []);
  const spinner = useRef<THREE.Group>(null);
  const target = useRef(new THREE.Vector3());
  // Single smoothed scroll value driving both the camera and the clouds.
  const smooth = useRef<number | null>(null);
  // Pivot on the tower's own vertical axis so it turns in place.
  const axis = bounds.all.getCenter(new THREE.Vector3());

  useEffect(() => onFrame(framing), [framing, onFrame]);

  // Ready once every shader is compiled, every label's font is in, and a few frames have been
  // drawn; until then the loading screen stays up instead of the model popping in piece by piece.
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const labelCount = about.length + boards.length;
  const labelsSynced = useRef(new Set<string>());
  const compiled = useRef(false);
  const framesDrawn = useRef(0);
  const readySent = useRef(false);
  useEffect(() => {
    let live = true;
    gl.compileAsync(scene, camera)
      .catch(() => {})
      .finally(() => {
        if (live) compiled.current = true;
      });
    return () => {
      live = false;
    };
  }, [gl, scene, camera]);
  useFrame(() => {
    if (readySent.current || !compiled.current || labelsSynced.current.size < labelCount) return;
    if (++framesDrawn.current < READY_FRAMES) return;
    readySent.current = true;
    onReady();
  });

  // Priority -1: runs before the clouds' frame callback, so they use this frame's scroll value.
  useFrame(({ camera, clock }, delta) => {
    cloth?.update(clock.elapsedTime);
    const raw = progress.current ?? 0;
    // Frame-rate independent ease towards the scrollbar; clamp delta so a stalled tab doesn't jump.
    smooth.current =
      smooth.current === null
        ? raw
        : THREE.MathUtils.damp(smooth.current, raw, SCROLL_DAMPING, Math.min(delta, 0.1));
    if (Math.abs(smooth.current - raw) < 1e-5) smooth.current = raw;
    onSmoothProgress(smooth.current);

    const y = THREE.MathUtils.lerp(framing.startY, framing.endY, smooth.current);
    target.current.set(framing.center.x, y, framing.center.z);
    if (framing.startY === framing.endY)
      target.current.addScaledVector(SCREEN_RIGHT, framing.leftDrift * smooth.current);
    camera.position.copy(target.current).addScaledVector(VIEW_DIR, framing.distance);
    _look.copy(target.current);
    const focusPose = focusPoses[focusIndex.current];
    if (focusPose && focus.current > 0) {
      camera.position.lerp(focusPose.position, focus.current);
      _look.lerp(focusPose.lookAt, focus.current);
    }
    camera.lookAt(_look);

    // Spin follows the (smoothed) camera: none until the marker reaches mid-screen, full at the end.
    const spinStart = Math.min(bounds.markerY, framing.startY);
    const range = spinStart - framing.endY;
    // When the whole tower fits on screen the camera never moves, so scrolling only spins it.
    const t =
      framing.startY === framing.endY
        ? smooth.current
        : range > 0
          ? THREE.MathUtils.clamp((spinStart - target.current.y) / range, 0, 1)
          : 0;
    if (spinner.current) spinner.current.rotation.y = SPIN * t;

    for (const f of flippers) setFlip(f, flip.current);
    if (lever) setFlip(lever, leverAngle.current);
    if (drum) setFlip(drum, drumAngle.current);
  }, -1);

  return (
    <>
      <KeyLight bounds={bounds} />
      <group ref={spinner} position={[axis.x, 0, axis.z]}>
        <group position={[-axis.x, 0, -axis.z]}>
          <primitive
            object={root}
            onClick={onClick}
            onPointerOver={onPointerOver}
            onPointerMove={onPointerOver}
            onPointerOut={onPointerOut}
          />
          {about.map((label) => (
            <Text
              key={label.key}
              font={ABOUT_TEXT.font}
              fontSize={label.size}
              color={ABOUT_TEXT.color}
              anchorX="center"
              anchorY="middle"
              position={label.position}
              quaternion={label.quaternion}
              onSync={() => labelsSynced.current.add(label.key)}
            >
              {label.text}
            </Text>
          ))}
          {boards.map((board, i) => (
            <Text
              key={i}
              font={VIEW_LABEL.font}
              fontSize={VIEW_LABEL.size}
              color={VIEW_LABEL.color}
              anchorX="center"
              anchorY="top"
              position={board.label.position}
              quaternion={board.label.quaternion}
              onSync={() => labelsSynced.current.add(`board-${i}`)}
              onClick={(e) => {
                e.stopPropagation();
                setFocused(i);
              }}
              onPointerOver={() => (document.body.style.cursor = "pointer")}
              onPointerOut={onPointerOut}
            >
              {VIEW_LABEL.text}
            </Text>
          ))}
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
  // The clouds read the camera's smoothed scroll value in the same frame, so the two never drift apart.
  const smoothProgress = useRef(0);
  const onSmoothProgress = useCallback((p: number) => {
    smoothProgress.current = p;
  }, []);
  const progress = useRef(0);
  // Scroll length, in viewport heights, so one scrolled pixel pans the camera by one on-screen pixel.
  const [pages, setPages] = useState(1);

  const onFrame = useMemo(
    // A tower that fits on screen still gets one screen of scroll, to drive its spin.
    () => (f: Framing) =>
      setPages(f.startY === f.endY ? 2 : 1 + Math.abs(f.startY - f.endY) / f.visibleHeight),
    [],
  );

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    progress.current = max > 0 ? el.scrollTop / max : 0;
  };

  // Loading screen until the model is downloaded, compiled and drawn, and the sun has filled.
  // Downloading counts for up to 90%; the rest waits for the model to report it's on screen.
  const { progress: loaded } = useProgress();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  // Then a portal tears open from the sun's centre onto the scene (or, with reduced motion, it fades).
  const [phase, setPhase] = useState<"loading" | "opening" | "open">("loading");
  const sunRef = useRef<SVGSVGElement>(null);
  const reduceMotion = useReducedMotion();

  return (
    <>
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
            {/* Mid quality: native resolution (capped on retina), antialiasing and soft shadows. */}
            <Canvas
              shadows
              dpr={RENDER_SCALE}
              gl={{ antialias: true }}
              camera={{ fov: FOV, near: 0.1, far: 500 }}
            >
              {/* Ambient fill and a rim from behind; the shadow-casting key light lives with the model. */}
              <hemisphereLight args={[HEMI_SKY, HEMI_GROUND, 1.5]} />
              <directionalLight position={[-10, 6, -8]} color={RIM_COLOR} intensity={0.8} />
              {/* Clouds drift up one screen over the whole scroll — slower than the tower, so they
                  read as further away. */}
              <SkyClouds scroll={smoothProgress} />
              <Suspense fallback={null}>
                <Favela
                  progress={progress}
                  onFrame={onFrame}
                  onSmoothProgress={onSmoothProgress}
                  onReady={onReady}
                />
              </Suspense>
            </Canvas>
            <Grain />
          </div>
        </div>
      </div>
      {phase !== "open" && (
        <motion.div
          className="absolute inset-0"
          animate={{ opacity: reduceMotion && phase === "opening" ? 0 : 1 }}
          transition={{ duration: 0.6 }}
          onAnimationComplete={() => reduceMotion && phase === "opening" && setPhase("open")}
        >
          <PortalReveal
            className="absolute inset-0 h-full w-full"
            open={phase === "opening" && !reduceMotion}
            origin={sunRef}
            onOpened={() => setPhase("open")}
          />
          {/* The sun shrinks away into the portal as it opens. */}
          <motion.div
            className="absolute inset-0"
            animate={phase === "opening" ? { opacity: 0, scale: 0.6 } : { opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.4, 0, 1, 1] }}
          >
            <SunLoader
              className="h-full w-full"
              sunRef={sunRef}
              progress={loaded * 0.9}
              done={ready}
              onFilled={() => setPhase("opening")}
            />
          </motion.div>
        </motion.div>
      )}
    </>
  );
};

useGLTF.preload(FAVELA_URL);

export default FavelaScene;
