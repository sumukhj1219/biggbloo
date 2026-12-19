"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Bounds,
  Center,
  OrbitControls,
  SpotLight,
  useDepthBuffer,
  useGLTF,
  useProgress,
  useTexture,
} from "@react-three/drei";
import { EffectComposer } from "@react-three/postprocessing";
import {
  animate,
  type AnimationPlaybackControls,
  type ValueAnimationTransition,
} from "motion/react";
import Cavity, { NO_CAVITY_LAYER } from "./CavityEffect";
import FilmGrain from "./FilmGrain";
import Noir from "./Noir";
import Grass, { GRASS_NAME } from "./Grass";
import RockDecals, { DECAL_NAME } from "./RockDecals";
import Wind from "./Wind";
import SideboardNav, { NAV_ITEMS } from "./SideboardNav";
import MonolithTitle from "./MonolithTitle";
import PlankLabels, { PLANK_LABELS } from "./PlankLabels";
import { FOOTBALL, useFootball } from "./Football";
import MonolithPebbles, { createPebbleMaterial } from "./MonolithPebbles";
import { isSwordPart, swordKind, type SwordKind } from "./swordMaterials";
import { TV_LIGHT_COLOR, createTvMaterials, isTvPart, tvKind, tvRank } from "./tv";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import Crane from "./Crane";
import {
  CRANE,
  groupSiteProps,
  isBamboo,
  isConstruction,
  isSiteProp,
  propRank,
  sitePart,
  type SitePart,
} from "./siteProps";
import Scaffold from "./Scaffold";
import Builder from "./Builder";
import Sleeper from "./Sleeper";
import { UNDER_CONSTRUCTION } from "@/lib/construction";
import WorkBoard, { WORKBOARD, WORKBOARD_ARM } from "./WorkBoard";
import { SCREEN_VIDEOS, WORKS } from "@/lib/works";
import { WorkScreens, isDisplay, useScreenFocus } from "./WorkScreens";
import InterestShelves, { isInterestStand, type Look } from "./Interests";
import TvClips from "./TvClips";
import { TV_CLIPS } from "@/lib/games";
import { fadeOutSound, getSound, soundVolume } from "@/lib/sounds";
import {
  EDGE_FADE_PARS,
  edgeFadeFromLandscape,
  edgeFadeUniforms,
  type EdgeFade,
} from "./edgeFade";

const ROCK_URL = "/models/rock.glb";
const SIDEBOARD = "Sideboard";
const HIDDEN_PARTS = ["Frame001", "Gear001", "Hour", "Minute", "Seconds"];

const useRockScene = () => {
  const { scene } = useGLTF(ROCK_URL);
  // Blender suffixes duplicates (Sideboard.001 loads as "Sideboard001"); the rest of the scene keys off "Sideboard".
  const board = scene.children.find((obj) => obj.name.startsWith(SIDEBOARD));
  if (board) board.name = SIDEBOARD;
  HIDDEN_PARTS.forEach((name) => scene.getObjectByName(name)?.removeFromParent());
  if (!UNDER_CONSTRUCTION) {
    scene.children
      .filter((obj) => isConstruction(obj.name))
      .forEach((obj) => obj.removeFromParent());
  }
  return scene;
};
const ROCK_COLOR = "#fc6f71";
const LANDSCAPE_COLOR = "#ffbd8a";

const PERLIN_URL = "/models/perlin.png";
const ROCK_NOISE_COLOR = "#fa9891";
const LANDSCAPE_NOISE_COLOR = "#f7d0a8";
const NOISE_REPEAT = 1.5;

const GRAIN_ACROSS = new THREE.Vector3(0.6, 8, 8);
const GRAIN_ALONG = new THREE.Vector3(8, 0.6, 8);
const GRAIN_ALONG_WIDE = new THREE.Vector3(1.2, 0.15, 1.2);
const GRAIN_ALONG_PLANK = new THREE.Vector3(8, 8, 0.6);

const BAMBOO: [color: string, grain: string] = ["#cfae5c", "#b38f42"];

const WOOD_PARTS: Record<string, [color: string, grain: string, direction: THREE.Vector3]> = {
  Sideboard: ["#d9a066", "#c98f57", GRAIN_ALONG_WIDE],
  Holder: ["#8a5a34", "#7d502d", GRAIN_ALONG],
  ...Object.fromEntries(
    Object.keys(PLANK_LABELS).map((name) => [name, ["#8a5a34", "#7d502d", GRAIN_ALONG_PLANK]]),
  ),
  [WORKBOARD]: ["#8a5a34", "#7d502d", GRAIN_ACROSS],
};

const CEMENT: [color: string, noise: string] = ["#b3b0a8", "#9c9990"];
const GOLD: [color: string, noise: string] = ["#d9a84e", "#c99a43"];

type Stripes = { colors: [string, string]; axis: THREE.Vector3; period: number };

const SITE_LOOK: Record<SitePart, [color: string, noise: string, stripes?: Stripes]> = {
  base: CEMENT,
  holder: [
    "#f4f0e6",
    "#d9d3c4",
    { colors: ["#ec5a2a", "#f4f0e6"], axis: new THREE.Vector3(0, 1, 0), period: 0.36 },
  ],
  zigzag: [
    "#f2c12e",
    "#d9a823",
    {
      colors: ["#1f1d1a", "#f2c12e"],
      axis: new THREE.Vector3(1, 1, 0).normalize(),
      period: 0.26,
    },
  ],
  cone: [
    "#f4661b",
    "#d9551a",
    { colors: ["#f4661b", "#f4f0e6"], axis: new THREE.Vector3(0, 1, 0), period: 0.24 },
  ],
  coneBase: ["#e35a17", "#c74d14"],
};

const METAL_PARTS: Record<string, [color: string, noise: string]> = {
  Gear: GOLD,
  "Worm Gear": ["#8d939e", "#7f8590"],
  Worm_Gear: ["#8d939e", "#7f8590"],
  [CRANE.gear]: GOLD,
  [CRANE.worm]: GOLD,
  [CRANE.drum]: GOLD,
  [CRANE.carrier]: CEMENT,
  brick: CEMENT,
  brick001: CEMENT,
};

const isPlank = (name: string) => name in PLANK_LABELS;

// Blender duplicates come through as "sframe001", "pebble002", ... so these match by prefix.
const isScreen = (name: string) => name.startsWith("sframe") || name.startsWith("sdisplay");
const isPebble = (name: string) => name.startsWith("pebble");

// The sword in the scene's own palette: edges in the worm gear's steel, the flat a darker steel, the
// fittings matching the gear, and the grip in plank brown wound with diagonal bands (the barricades'
// stripe style), so it reads as part of the same world.
const STEEL: [color: string, noise: string] = ["#8d939e", "#7f8590"];
// How much metal sheen each sword part shows in shadow (the cord grip shows none).
const SWORD_SHEEN: Record<SwordKind, number> = { blade: 0.9, body: 0.5, fitting: 0.75, grip: 0 };
const SWORD_LOOK: Record<SwordKind, [color: string, noise: string, stripes?: Stripes]> = {
  blade: ["#a3a9b3", "#949aa4"],
  body: ["#5d6169", "#52565d"],
  fitting: STEEL,
  grip: [
    "#8a5a34",
    "#7d502d",
    { colors: ["#5e3b20", "#8a5a34"], axis: new THREE.Vector3(0.55, 0.55, 1).normalize(), period: 0.12 },
  ],
};

const SCREEN_FRAME: [color: string, grain: string] = ["#8a5a34", "#7d502d"];
// Blank glass until SCREEN_VIDEOS (lib/works.ts) has clips for the screens.
const SCREEN_GLASS: [color: string, noise: string] = ["#2c2832", "#38333f"];
// The hand-placed GLB pebbles are ~0.2 units across; this scales their speckles to match the scattered ones.
const GLB_PEBBLE_UNIT = 8;
const GLB_PEBBLE_COLOR = "#3a3a40";
const FOOTBALL_LOOK: [color: string, noise: string, patch: string] = ["#f4f0e6", "#ddd7ca", "#24211f"];

const isRotorPart = (name: string) =>
  name === "Rotor" || name === "Gear" || name.startsWith("Worm");

// Metal sheen for surfaces in shadow: a glint along edges that turn away from the viewer (rim) and a soft
// fake reflection of the bright sky on faces angled up toward it. Both fade out as real light arrives, so
// lit steel looks unchanged and only the dark parts pick up a metallic shine.
const SHEEN_COLOR = "#dfe6f0";
const SHEEN_FRAGMENT = `
  vec3 sheenView = normalize(vViewPosition);
  float sheenRim = pow(1.0 - abs(dot(normal, sheenView)), 2.5);
  float sheenSky = smoothstep(0.25, 0.9, reflect(-sheenView, normal).y);
  float sheenDark = 1.0 - smoothstep(0.04, 0.35, dot(outgoingLight, vec3(0.299, 0.587, 0.114)));
  outgoingLight += sheenColor * (sheenRim * 0.9 + sheenSky * 0.3) * sheenStrength * sheenDark;
`;

// A football's 12 black pentagons sit on the vertices of an icosahedron; a dark disc around each reads as one.
const FOOTBALL_PATCHES_PARS = `
uniform vec3 patchColor;
float footballPatch(vec3 dir) {
  const float g = 1.618034;
  vec3 v[6];
  v[0] = vec3(0.0, 1.0, g); v[1] = vec3(0.0, -1.0, g); v[2] = vec3(1.0, g, 0.0);
  v[3] = vec3(-1.0, g, 0.0); v[4] = vec3(g, 0.0, 1.0); v[5] = vec3(-g, 0.0, 1.0);
  float best = 0.0;
  for (int i = 0; i < 6; i++) best = max(best, abs(dot(dir, normalize(v[i]))));
  return step(0.95, best); // ~18° caps: about 30% of the ball, like a real one
}
`;

const createNoiseMaterial = (
  color: string,
  noiseColor: string,
  noiseMap: THREE.Texture,
  noiseScale: number,
  fade?: { edge: EdgeFade; dpr: number },
  grain?: THREE.Vector3,
  stripes?: Stripes,
  patches?: string,
  sheen?: number,
) => {
  const material = new THREE.MeshLambertMaterial({ color, flatShading: true });
  material.customProgramCacheKey = () =>
    `noise${fade ? "-fade" : ""}${grain ? "-grain" : ""}${stripes ? "-stripes" : ""}${patches ? "-patches" : ""}${sheen ? "-sheen" : ""}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.noiseMap = { value: noiseMap };
    shader.uniforms.noiseColor = { value: new THREE.Color(noiseColor) };
    shader.uniforms.noiseScale = { value: noiseScale };
    if (grain) shader.uniforms.grainScale = { value: grain };
    if (stripes) {
      shader.uniforms.stripeA = { value: new THREE.Color(stripes.colors[0]) };
      shader.uniforms.stripeB = { value: new THREE.Color(stripes.colors[1]) };
      shader.uniforms.stripeAxis = { value: stripes.axis };
      shader.uniforms.stripePeriod = { value: stripes.period };
    }
    if (patches) shader.uniforms.patchColor = { value: new THREE.Color(patches) };
    if (sheen) {
      shader.uniforms.sheenColor = { value: new THREE.Color(SHEEN_COLOR) };
      shader.uniforms.sheenStrength = { value: sheen };
    }
    if (fade) Object.assign(shader.uniforms, edgeFadeUniforms(fade.edge, fade.dpr));

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vNoisePos;
        ${fade ? "varying vec2 vFadePos;" : ""}`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vNoisePos = transformed * vec3(
          length(modelMatrix[0].xyz),
          length(modelMatrix[1].xyz),
          length(modelMatrix[2].xyz)
        );
        ${fade ? "vFadePos = position.xz;" : ""}`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D noiseMap;
        uniform vec3 noiseColor;
        uniform float noiseScale;
        ${grain ? "uniform vec3 grainScale;" : ""}
        ${stripes ? "uniform vec3 stripeA; uniform vec3 stripeB; uniform vec3 stripeAxis; uniform float stripePeriod;" : ""}
        ${patches ? FOOTBALL_PATCHES_PARS : ""}
        ${sheen ? "uniform vec3 sheenColor; uniform float sheenStrength;" : ""}
        varying vec3 vNoisePos;
        ${fade ? EDGE_FADE_PARS : ""}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        ${fade ? "edgeFade();" : ""}
        vec3 faceNormal = normalize(cross(dFdx(vNoisePos), dFdy(vNoisePos)));
        vec3 blend = pow(abs(faceNormal), vec3(4.0));
        blend /= blend.x + blend.y + blend.z;
        vec3 p = vNoisePos * noiseScale${grain ? " * grainScale" : ""};
        float noise = texture2D(noiseMap, p.yz).r * blend.x
                    + texture2D(noiseMap, p.xz).r * blend.y
                    + texture2D(noiseMap, p.xy).r * blend.z;
        ${grain ? "noise = smoothstep(0.35, 0.85, 0.5 + 0.5 * sin(noise * 40.0)) * 0.8;" : ""}
        ${
          stripes
            ? `float band = step(0.5, fract(dot(vNoisePos, stripeAxis) / stripePeriod));
        diffuseColor.rgb = mix(stripeA, stripeB, band) * (1.0 - noise * 0.12);`
            : "diffuseColor.rgb = mix(diffuseColor.rgb, noiseColor, noise);"
        }
        ${patches ? "diffuseColor.rgb = mix(diffuseColor.rgb, patchColor * (1.0 - noise * 0.3), footballPatch(normalize(vNoisePos)));" : ""}`,
      );
    if (sheen) {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `${SHEEN_FRAGMENT}
        #include <opaque_fragment>`,
      );
    }
  };
  return material;
};

type Axes = Partial<Record<"x" | "y" | "z", number>>;

const tween = (
  vector: THREE.Vector3,
  to: Axes,
  options: ValueAnimationTransition<number>,
) => {
  const from = vector.clone();
  const target = new THREE.Vector3(to.x ?? from.x, to.y ?? from.y, to.z ?? from.z);
  return animate(0, 1, { ...options, onUpdate: (t) => vector.lerpVectors(from, target, t) });
};

const CHAINS_FADE_IN_MS = 2500;
const CHAINS_FADE_OUT_MS = 1000;

const BUILD_EASE = [0.22, 1, 0.36, 1] as const;
const PROPS_LEAD = UNDER_CONSTRUCTION ? 1.4 : 0;
const BUILD = {
  landscape: { delay: 0, duration: 0.9, drop: 1.5 },
  siteProps: { delay: 0.6, stagger: 0.12, duration: 1.1 },
  rotor: { delay: PROPS_LEAD + 0.6, stagger: 0.2, duration: 0.6 },
  monolith: { delay: PROPS_LEAD + 1.2, duration: 1.1 },
  smallRocks: { delay: PROPS_LEAD + 2.1, stagger: 0.1 },
  stand: { delay: PROPS_LEAD + 2.5, stagger: 0.12 },
  planks: { delay: PROPS_LEAD + 2.3, stagger: 0.12 },
  screens: { delay: PROPS_LEAD + 2.4, stagger: 0.07 },
  decor: { delay: PROPS_LEAD + 2.2, stagger: 0.08 },
  tv: { delay: PROPS_LEAD + 2.3, stagger: 0.05 },
  holderRocks: { delay: PROPS_LEAD + 2.9, stagger: 0.12, duration: 0.6 },
  grass: { delay: PROPS_LEAD + 3.5, duration: 0.9 },
};

const BUILD_END = BUILD.grass.delay + BUILD.grass.duration;

const ROTOR_ORDER = ["Rotor", "Gear", "Worm"];

const sinkDepth = (obj: THREE.Object3D, y: number) => {
  if (typeof obj.userData.propHeight === "number") return obj.userData.propHeight + 0.05;
  if (!(obj instanceof THREE.Mesh)) return 0;
  obj.geometry.computeBoundingBox();
  const top = y + obj.geometry.boundingBox!.max.y * obj.scale.y;
  return Math.max(0, top + 0.05);
};

const groundClip = (root: THREE.Object3D, objects: THREE.Object3D[]) => {
  root.updateWorldMatrix(true, false);
  const groundY = root.localToWorld(new THREE.Vector3()).y;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -groundY);
  const meshes: THREE.Mesh[] = [];
  objects.forEach((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes.push(obj);
      // Opt-in children (e.g. pebbles stuck to the monolith) rise and sink through the ground with it.
      obj.traverse((child) => {
        if (child !== obj && child instanceof THREE.Mesh && child.userData.clipWithParent) meshes.push(child);
      });
    } else obj.traverse((child) => child instanceof THREE.Mesh && meshes.push(child));
  });
  const materials = new Set(meshes.map((mesh) => mesh.material as THREE.Material));
  materials.forEach((m) => (m.clippingPlanes = [plane]));
  return () => materials.forEach((m) => (m.clippingPlanes = null));
};

// The free-standing sideboard and the post it sits on.
const STAND = ["Holder", SIDEBOARD];

type BuildParts = {
  landscape?: THREE.Object3D;
  rotor: THREE.Object3D[];
  monolith?: THREE.Object3D;
  smallRocks: THREE.Object3D[];
  holderRocks: THREE.Object3D[];
  stand: THREE.Object3D[];
  planks: THREE.Object3D[];
  screens: THREE.Object3D[];
  decor: THREE.Object3D[];
  tv: THREE.Object3D[];
  sword: THREE.Object3D[];
  siteProps: THREE.Object3D[];
  grass?: THREE.Object3D;
};

const findBuildParts = (scene: THREE.Object3D): BuildParts => {
  const parts: BuildParts = {
    rotor: [],
    smallRocks: [],
    holderRocks: [],
    stand: [],
    planks: [],
    screens: [],
    decor: [],
    tv: [],
    sword: [],
    siteProps: [],
  };
  scene.traverse((obj) => {
    if (obj.name === "Landscape") parts.landscape = obj;
    else if (isRotorPart(obj.name)) parts.rotor.push(obj);
    else if (obj.name === "Monolith") parts.monolith = obj;
    else if (obj.name === GRASS_NAME) parts.grass = obj;
    else if (obj.name.startsWith("small-rock")) parts.smallRocks.push(obj);
    else if (isPlank(obj.name) || isInterestStand(obj.name)) parts.planks.push(obj);
    else if (isScreen(obj.name)) parts.screens.push(obj);
    else if (isPebble(obj.name) || obj.name === FOOTBALL) parts.decor.push(obj);
    else if (isTvPart(obj.name)) parts.tv.push(obj);
    else if (isSwordPart(obj.name)) parts.sword.push(obj);
    else if (isSiteProp(obj.name) && obj.parent === scene) parts.siteProps.push(obj);
    else if (obj.name.startsWith("holder-rock")) parts.holderRocks.push(obj);
  });
  const order = (obj: THREE.Object3D) =>
    ROTOR_ORDER.findIndex((prefix) => obj.name.startsWith(prefix));
  parts.rotor.sort((a, b) => order(a) - order(b));
  parts.tv.sort((a, b) => tvRank(a.name) - tvRank(b.name));
  parts.siteProps.sort((a, b) => propRank(a.name) - propRank(b.name));
  // Top to bottom down the face; each frame shares its screen's origin, so they sort side by side.
  parts.screens.sort((a, b) => b.position.y - a.position.y);
  parts.stand = STAND.map((name) => scene.getObjectByName(name)).filter(
    (obj): obj is THREE.Object3D => obj !== undefined,
  );
  return parts;
};

const allParts = ({
  landscape,
  rotor,
  monolith,
  smallRocks,
  holderRocks,
  stand,
  planks,
  screens,
  decor,
  tv,
  sword,
  siteProps,
  grass,
}: BuildParts) =>
  [
    landscape,
    ...rotor,
    monolith,
    ...smallRocks,
    ...holderRocks,
    ...stand,
    ...planks,
    ...screens,
    ...decor,
    ...tv,
    ...sword,
    ...siteProps,
    grass,
  ].filter(
    (obj): obj is THREE.Object3D => obj !== undefined,
  );

const SPIN_GROUP = "MonolithGroup";
const SPIN_STEP = Math.PI / 2;
const DEFAULT_SPIN = -SPIN_STEP;

const groupMonolith = (scene: THREE.Object3D) => {
  const existing = scene.getObjectByName(SPIN_GROUP);
  if (existing) return existing;
  const group = new THREE.Group();
  group.name = SPIN_GROUP;
  scene.add(group);
  const members = scene.children.filter(
    (obj) =>
      obj.name === "Monolith" ||
      isRotorPart(obj.name) ||
      obj.name.startsWith("holder-rock") ||
      isPlank(obj.name) ||
      isInterestStand(obj.name) ||
      isScreen(obj.name) ||
      isPebble(obj.name) ||
      isTvPart(obj.name) ||
      obj.name === WORKBOARD ||
      obj.name === WORKBOARD_ARM,
  );
  members.forEach((obj) => group.attach(obj));
  return group;
};

type Spin = {
  target: number | null;
  controls: AnimationPlaybackControls | null;
  sound: number | null;
  jam: number | null;
};

const GEAR_FADE_MS = 250;

const startGear = (spin: Spin) => {
  const gear = getSound("metal");
  if (spin.sound !== null) gear.stop(spin.sound);
  spin.sound = gear.play();
};

const stopGear = (spin: Spin, fade = GEAR_FADE_MS) => {
  if (spin.sound === null) return;
  fadeOutSound("metal", spin.sound, fade);
  spin.sound = null;
};

const JAM_MS = 350;

const jamGear = (spin: Spin) => {
  if (spin.jam !== null) window.clearTimeout(spin.jam);
  startGear(spin);
  spin.jam = window.setTimeout(() => {
    spin.jam = null;
    stopGear(spin);
  }, JAM_MS);
};

const resetSpin = (group: THREE.Object3D) => {
  group.rotation.y = DEFAULT_SPIN;
};

// Quarter turns from the default spin for each NAV_ITEMS entry: About faces the camera at rest, then Works,
// Games and Interests are one, two and three quarter turns on.
const NAV_TURNS = [0, 1, 2, 3];
const TURN = Math.PI * 2;
const spinFor = (item: string) => DEFAULT_SPIN + NAV_TURNS[NAV_ITEMS.indexOf(item)] * SPIN_STEP;
const WORKS_SPIN = spinFor("Works");
const INTERESTS_SPIN = spinFor("Interests");
const GAMES_SPIN = spinFor("Games");

const facesSpin = (angle: number | null, face: number) =>
  angle !== null && Math.abs(angle - face - TURN * Math.round((angle - face) / TURN)) < 0.1;
const facesWorks = (angle: number | null) => facesSpin(angle, WORKS_SPIN);

const spinTo = (group: THREE.Object3D, spin: Spin, angle: number) => {
  const current = spin.target ?? group.rotation.y;
  animateSpin(group, spin, angle + TURN * Math.round((current - angle) / TURN));
};

const animateSpin = (group: THREE.Object3D, spin: Spin, target: number) => {
  spin.target = target;
  spin.controls?.stop();
  startGear(spin);
  const controls = animate(group.rotation.y, spin.target, {
    type: "spring",
    bounce: 0.25,
    duration: 0.7,
    onUpdate: (y) => (group.rotation.y = y),
  });
  spin.controls = controls;
  controls.finished.then(() => {
    if (spin.controls === controls) stopGear(spin);
  });
};

const playBuild = (parts: BuildParts, root: THREE.Object3D) => {
  const objects = allParts(parts);
  const original = objects.map((obj) => ({
    obj,
    position: obj.position.clone(),
    scale: obj.scale.clone(),
  }));
  const controls: AnimationPlaybackControls[] = [];
  const timers: number[] = [];
  const ease = { ease: BUILD_EASE };
  const reveal = (obj: THREE.Object3D, delay: number) => {
    timers.push(window.setTimeout(() => (obj.visible = true), delay * 1000));
  };

  const {
    landscape,
    rotor,
    monolith,
    smallRocks,
    holderRocks,
    stand,
    planks,
    screens,
    decor,
    tv,
    sword,
    siteProps,
    grass,
  } = parts;
  if (landscape) {
    const y = landscape.position.y;
    landscape.position.y = y - BUILD.landscape.drop;
    reveal(landscape, BUILD.landscape.delay);
    controls.push(tween(landscape.position, { y }, { ...ease, ...BUILD.landscape }));
  }

  const unclipProps = groundClip(root, siteProps);
  const propRises = siteProps.map((prop, i) => {
    const y = prop.position.y;
    const delay = BUILD.siteProps.delay + i * BUILD.siteProps.stagger;
    prop.position.y = y - sinkDepth(prop, y);
    reveal(prop, delay);
    const rise = tween(prop.position, { y }, { ...ease, duration: BUILD.siteProps.duration, delay });
    controls.push(rise);
    return rise.finished;
  });
  Promise.all(propRises).then(unclipProps);

  const underground = monolith ? [...rotor, monolith] : rotor;
  const unclipUnderground = groundClip(root, underground);
  const unclip = () => {
    unclipProps();
    unclipUnderground();
  };
  const rises = underground.map((obj) => {
    const index = rotor.indexOf(obj);
    const step =
      index === -1
        ? BUILD.monolith
        : { duration: BUILD.rotor.duration, delay: BUILD.rotor.delay + index * BUILD.rotor.stagger };
    const y = obj.position.y;
    obj.position.y = y - sinkDepth(obj, y);
    reveal(obj, step.delay);
    const rise = tween(obj.position, { y }, { ...ease, ...step });
    controls.push(rise);
    return rise.finished;
  });
  Promise.all(rises).then(unclipUnderground);
  smallRocks.forEach((rock, i) => {
    const { x, y, z } = rock.scale;
    const delay = BUILD.smallRocks.delay + i * BUILD.smallRocks.stagger;
    rock.scale.setScalar(0);
    reveal(rock, delay);
    controls.push(
      tween(rock.scale, { x, y, z }, { type: "spring", bounce: 0.4, duration: 0.7, delay }),
    );
  });
  holderRocks.forEach((holder, i) => {
    const { x, z } = holder.position;
    const delay = BUILD.holderRocks.delay + i * BUILD.holderRocks.stagger;
    holder.position.x = monolith?.position.x ?? 0;
    holder.position.z = monolith?.position.z ?? 0;
    reveal(holder, delay);
    controls.push(
      tween(holder.position, { x, z }, { ...ease, duration: BUILD.holderRocks.duration, delay }),
    );
  });
  const pop = (objects: THREE.Object3D[], step: { delay: number; stagger: number }) =>
    objects.forEach((obj, i) => {
      const { x, y, z } = obj.scale;
      const delay = step.delay + i * step.stagger;
      obj.scale.setScalar(0);
      reveal(obj, delay);
      controls.push(
        tween(obj.scale, { x, y, z }, { type: "spring", bounce: 0.4, duration: 0.6, delay }),
      );
    });
  pop(stand, BUILD.stand);
  pop(planks, BUILD.planks);
  pop(decor, BUILD.decor);
  pop(tv, BUILD.tv);
  // All parts share one pivot, so popping them together grows the sword as a single piece.
  pop(sword, { delay: BUILD.decor.delay + 0.3, stagger: 0 });
  // A screen and its frame pop as one: same slot, same delay.
  let slot = -1;
  screens.forEach((obj, i) => {
    if (i === 0 || Math.abs(obj.position.y - screens[i - 1].position.y) > 1e-3) slot++;
    pop([obj], { delay: BUILD.screens.delay + slot * BUILD.screens.stagger, stagger: 0 });
  });
  if (grass) {
    grass.scale.y = 0;
    reveal(grass, BUILD.grass.delay);
    controls.push(tween(grass.scale, { y: 1 }, { ...ease, ...BUILD.grass }));
  }

  const stop = () => {
    timers.forEach((t) => window.clearTimeout(t));
    controls.forEach((c) => c.stop());
  };
  const restore = () => {
    stop();
    unclip();
    original.forEach(({ obj, position, scale }) => {
      obj.position.copy(position);
      obj.scale.copy(scale);
      obj.visible = true;
    });
  };
  const home = new Map(original.map(({ obj, position }) => [obj, position]));
  return { stop, restore, home };
};

type Build = ReturnType<typeof playBuild>;

const TEARDOWN_EASE = [0.55, 0, 1, 0.45] as const;
const PROPS_TAIL = UNDER_CONSTRUCTION ? 0.8 : 0;
const TEARDOWN = {
  siteProps: { delay: 0, stagger: 0.1, duration: 0.6 },
  grass: { delay: PROPS_TAIL, duration: 0.5 },
  holderRocks: { delay: PROPS_TAIL + 0.3, stagger: 0.08, duration: 0.45 },
  stand: { delay: PROPS_TAIL + 0.55, stagger: 0.08, duration: 0.3 },
  planks: { delay: PROPS_TAIL + 0.2, stagger: 0.08, duration: 0.3 },
  screens: { delay: PROPS_TAIL + 0.1, stagger: 0.03, duration: 0.25 },
  decor: { delay: PROPS_TAIL + 0.5, stagger: 0.06, duration: 0.3 },
  tv: { delay: PROPS_TAIL + 0.1, stagger: 0.03, duration: 0.3 },
  smallRocks: { delay: PROPS_TAIL + 0.75, stagger: 0.06, duration: 0.3 },
  monolith: { delay: PROPS_TAIL + 1.2, duration: 0.8 },
  rotor: { delay: PROPS_TAIL + 1.9, stagger: 0.12, duration: 0.45 },
  landscape: { delay: PROPS_TAIL + 2.5, duration: 0.6 },
};

const playTeardown = (
  parts: BuildParts,
  root: THREE.Object3D,
  home: Build["home"],
  onDone: () => void,
) => {
  const controls: AnimationPlaybackControls[] = [];
  const ease = { ease: TEARDOWN_EASE };
  const hideAfter = (obj: THREE.Object3D, c: AnimationPlaybackControls) => {
    c.finished.then(() => (obj.visible = false));
    controls.push(c);
  };
  const homeOf = (obj: THREE.Object3D) => home.get(obj) ?? obj.position;

  const {
    landscape,
    rotor,
    monolith,
    smallRocks,
    holderRocks,
    stand,
    planks,
    screens,
    decor,
    tv,
    sword,
    siteProps,
    grass,
  } = parts;
  if (grass) hideAfter(grass, tween(grass.scale, { y: 0 }, { ...ease, ...TEARDOWN.grass }));
  [...holderRocks].reverse().forEach((holder, i) => {
    const axis = monolith ? homeOf(monolith) : new THREE.Vector3();
    const delay = TEARDOWN.holderRocks.delay + i * TEARDOWN.holderRocks.stagger;
    hideAfter(
      holder,
      tween(
        holder.position,
        { x: axis.x, z: axis.z },
        { ...ease, duration: TEARDOWN.holderRocks.duration, delay },
      ),
    );
  });
  const shrink = (objects: THREE.Object3D[], step: { delay: number; stagger: number; duration: number }) =>
    [...objects].reverse().forEach((obj, i) => {
      const delay = step.delay + i * step.stagger;
      hideAfter(obj, tween(obj.scale, { x: 0, y: 0, z: 0 }, { ...ease, duration: step.duration, delay }));
    });
  shrink(planks, TEARDOWN.planks);
  shrink(screens, TEARDOWN.screens);
  shrink(decor, TEARDOWN.decor);
  shrink(tv, TEARDOWN.tv);
  shrink(sword, { ...TEARDOWN.decor, stagger: 0 });
  shrink(stand, TEARDOWN.stand);
  shrink(smallRocks, TEARDOWN.smallRocks);
  const unclip = groundClip(root, [...siteProps, ...(monolith ? [...rotor, monolith] : rotor)]);
  const sink = (obj: THREE.Object3D, step: { delay: number; duration: number }) => {
    const home = homeOf(obj).y;
    const c = tween(obj.position, { y: home - sinkDepth(obj, home) }, { ...ease, ...step });
    hideAfter(obj, c);
  };
  siteProps.forEach((prop, i) =>
    sink(prop, {
      delay: TEARDOWN.siteProps.delay + i * TEARDOWN.siteProps.stagger,
      duration: TEARDOWN.siteProps.duration,
    }),
  );
  if (monolith) sink(monolith, TEARDOWN.monolith);
  [...rotor].reverse().forEach((obj, i) =>
    sink(obj, {
      delay: TEARDOWN.rotor.delay + i * TEARDOWN.rotor.stagger,
      duration: TEARDOWN.rotor.duration,
    }),
  );
  if (landscape) {
    hideAfter(
      landscape,
      tween(landscape.scale, { x: 0, y: 0, z: 0 }, { ...ease, ...TEARDOWN.landscape }),
    );
  }

  let cancelled = false;
  Promise.all(controls.map((c) => c.finished)).then(() => !cancelled && onDone());
  return () => {
    cancelled = true;
    controls.forEach((c) => c.stop());
    unclip();
  };
};

const LIGHT_DIR_VIEW = new THREE.Vector3(-0.5, 0.6, 0.7).normalize();

const CameraLight = ({ radius }: { radius: number }) => {
  const ref = useRef<THREE.DirectionalLight>(null);

  useLayoutEffect(() => {
    const light = ref.current;
    if (!light) return;
    const cam = light.shadow.camera;
    cam.left = cam.bottom = -radius * 1.1;
    cam.right = cam.top = radius * 1.1;
    cam.near = radius * 0.1;
    cam.far = radius * 4;
    cam.updateProjectionMatrix();
    light.shadow.normalBias = radius * 0.005;
  }, [radius]);

  useFrame(({ camera }) => {
    ref.current?.position
      .copy(LIGHT_DIR_VIEW)
      .applyQuaternion(camera.quaternion)
      .multiplyScalar(radius * 2);
  });

  return (
    <directionalLight ref={ref} castShadow intensity={0.9} shadow-mapSize={[2048, 2048]} />
  );
};

// Up high to the left and a little toward the camera, far enough out that the source sits above the frame:
// the beam enters from the dark sky at its brightest and fades out just past the monolith.
const SPOT_OFFSET = new THREE.Vector3(-0.55, 1, 0.45).multiplyScalar(1.6);
const SPOT_ANGLE = 0.22;

const SPOT_INTENSITY = 4.2;
const SPOT_HAZE = 0.35;
const SPOT_REVEAL = { duration: 2.6, ease: [0.4, 0, 0.2, 1] } as const;
const SPOT_HIDE = { duration: 0.5, ease: "easeIn" } as const;

type SpotlightProps = {
  monolith: THREE.Object3D;
  radius: number;
  /** Turn on (after `delay` seconds) or off. */
  show: boolean;
  delay: number;
};

/**
 * A shaft of light falling on the monolith: a real spotlight (lit pool, shadows) plus a visible cone.
 * It arrives last: the beam grows down out of the sky while the light on the stone fades up, top first.
 */
const MonolithSpotlight = ({ monolith, radius, show, delay }: SpotlightProps) => {
  const ref = useRef<THREE.SpotLight>(null);
  const reach = SPOT_OFFSET.length() * radius;
  const distance = reach * 1.35;
  const reveal = useRef({ value: 0, controls: null as AnimationPlaybackControls | null });

  useEffect(() => {
    const r = reveal.current;
    r.controls?.stop();
    r.controls = animate(r.value, show ? 1 : 0, {
      ...(show ? { ...SPOT_REVEAL, delay } : SPOT_HIDE),
      onUpdate: (v) => (r.value = v),
    });
    return () => r.controls?.stop();
  }, [show, delay]);
  // Lets the haze fade softly where it meets the stone and the ground instead of slicing through them.
  const depthBuffer = useDepthBuffer({ size: 256 });

  useLayoutEffect(() => {
    const light = ref.current;
    if (!light) return;
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = radius * 0.005;
    // The cone is see-through haze, not a surface: keep it out of the cavity outline pass.
    light.traverse((obj) => obj !== light && obj.layers.set(NO_CAVITY_LAYER));
  }, [radius]);

  useFrame(() => {
    const light = ref.current;
    if (!light) return;
    monolith.getWorldPosition(light.target.position);
    light.target.updateMatrixWorld();
    light.position.copy(light.target.position).addScaledVector(SPOT_OFFSET, radius);

    // Set every frame, so a re-render's props can't snap it back to fully on.
    // Never toggles `visible`: a change in light count recompiles every lit material (a stall right as it
    // appears). At zero intensity it's simply dark, and its shaders were compiled with everything else.
    const p = reveal.current.value;
    light.intensity = SPOT_INTENSITY * THREE.MathUtils.smoothstep(p, 0.15, 0.85);
    // The lit range sweeps down from the source, so the stone lights up top first.
    light.distance = THREE.MathUtils.lerp(reach * 0.55, distance, p);
    light.traverse((obj) => {
      const uniforms = (obj as THREE.Mesh).material instanceof THREE.ShaderMaterial
        ? ((obj as THREE.Mesh).material as THREE.ShaderMaterial).uniforms
        : null;
      if (!uniforms?.attenuation) return;
      // The haze is brightest at the source and fades over `attenuation`: growing it extends the beam down.
      uniforms.attenuation.value = Math.max(1e-3, reach * 1.25 * p);
      uniforms.opacity.value = SPOT_HAZE * Math.min(1, p * 1.6);
    });
  });

  return (
    <SpotLight
      ref={ref}
      castShadow
      shadow-mapSize={[1024, 1024]}
      color={TV_LIGHT_COLOR}
      intensity={0}
      decay={0}
      angle={SPOT_ANGLE}
      penumbra={0.7}
      distance={distance}
      depthBuffer={depthBuffer}
      attenuation={reach * 1.25}
      anglePower={6}
      opacity={0}
      radiusTop={radius * 0.04}
      radiusBottom={Math.tan(SPOT_ANGLE) * distance}
    />
  );
};

const TV_GLOW = 0.75;
const TV_SPILL = { intensity: 1.6, distance: 3.2, decay: 2 };

type TvPowerProps = {
  group: THREE.Object3D;
  show: boolean;
  delay: number;
  /** Let the static move; otherwise it holds one frame. */
  animated: boolean;
};

/**
 * Switches the TV on with the spotlight: the static on its screen, and its light tubes, which have their own
 * glow plus a soft spill onto the stone.
 * The spill lights hang off the always-visible group, not the tubes: hiding a light changes the light count,
 * which recompiles every lit material.
 */
const TvPower = ({ group, show, delay, animated }: TvPowerProps) => {
  const tubes = useMemo(
    () =>
      group.children.filter(
        (obj): obj is THREE.Mesh => obj instanceof THREE.Mesh && tvKind(obj.name) === "lights",
      ),
    [group],
  );
  const spots = useMemo(
    () =>
      tubes.map((tube) => {
        tube.geometry.computeBoundingBox();
        return tube.geometry
          .boundingBox!.getCenter(new THREE.Vector3())
          .applyQuaternion(tube.quaternion)
          .add(tube.position);
      }),
    [tubes],
  );
  const screens = useMemo(
    () =>
      group.children.filter(
        (obj): obj is THREE.Mesh => obj instanceof THREE.Mesh && tvKind(obj.name) === "screen",
      ),
    [group],
  );
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  const reveal = useRef({ value: 0, controls: null as AnimationPlaybackControls | null });

  useEffect(() => {
    const r = reveal.current;
    r.controls?.stop();
    r.controls = animate(r.value, show ? 1 : 0, {
      ...(show ? { ...SPOT_REVEAL, delay } : SPOT_HIDE),
      onUpdate: (v) => (r.value = v),
    });
    return () => r.controls?.stop();
  }, [show, delay]);

  useFrame(({ clock }) => {
    const p = reveal.current.value;
    screens.forEach(({ material }) => {
      if (!(material instanceof THREE.ShaderMaterial)) return;
      material.uniforms.power.value = p;
      material.uniforms.time.value = animated ? clock.elapsedTime : 0;
    });
    tubes.forEach((tube, i) => {
      const light = lights.current[i];
      if (light) light.intensity = TV_SPILL.intensity * p;
      if (tube.material instanceof THREE.MeshStandardMaterial) {
        tube.material.emissiveIntensity = TV_GLOW * p;
      }
    });
  });

  return createPortal(
    spots.map((position, i) => (
      <pointLight
        key={i}
        ref={(light) => {
          lights.current[i] = light;
        }}
        position={position}
        color={TV_LIGHT_COLOR}
        intensity={0}
        distance={TV_SPILL.distance}
        decay={TV_SPILL.decay}
      />
    )),
    group,
  );
};

type RockProps = { closing: boolean; onClosed: () => void };
type LoadProps = {
  /** Hold the build animation until the page has taken its loader down. */
  ready: boolean;
  /** Everything is downloaded and its shaders compiled, so the first frames won't stall. */
  onLoaded: () => void;
};

const Rock = ({ closing, onClosed, ready, onLoaded }: RockProps & LoadProps) => {
  const scene = useRockScene();
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  // A studio-like reflection map for the metal pebbles only; the rest of the scene doesn't use it.
  const metalEnv = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const texture = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    return texture;
  }, [gl]);
  useEffect(() => () => metalEnv.dispose(), [metalEnv]);
  const loaded = useRef(onLoaded);
  useLayoutEffect(() => {
    loaded.current = onLoaded;
  });
  const perlin = useTexture(PERLIN_URL, (tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  });
  const radius = useMemo(
    () => new THREE.Box3().setFromObject(scene).getBoundingSphere(new THREE.Sphere()).radius,
    [scene],
  );
  const dpr = useThree((state) => state.viewport.dpr);
  const edge = useMemo(() => {
    let landscape: THREE.Mesh | undefined;
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === "Landscape") landscape = obj;
    });
    return landscape ? edgeFadeFromLandscape(landscape) : undefined;
  }, [scene]);

  useLayoutEffect(() => {
    const noiseScale = NOISE_REPEAT / radius;
    const material = createNoiseMaterial(ROCK_COLOR, ROCK_NOISE_COLOR, perlin, noiseScale);
    const landscapeMaterial = createNoiseMaterial(
      LANDSCAPE_COLOR,
      LANDSCAPE_NOISE_COLOR,
      perlin,
      noiseScale,
      edge && { edge, dpr },
    );
    const partMaterials: Record<string, THREE.Material> = Object.fromEntries([
      ...Object.entries(WOOD_PARTS).map(([name, [color, grain, direction]]) => [
        name,
        createNoiseMaterial(color, grain, perlin, noiseScale, undefined, direction),
      ]),
      ...Object.entries(METAL_PARTS).map(([name, [color, noise]]) => [
        name,
        createNoiseMaterial(color, noise, perlin, noiseScale),
      ]),
      [WORKBOARD_ARM, createNoiseMaterial(ROCK_COLOR, ROCK_NOISE_COLOR, perlin, noiseScale)],
      [
        FOOTBALL,
        createNoiseMaterial(
          FOOTBALL_LOOK[0],
          FOOTBALL_LOOK[1],
          perlin,
          noiseScale,
          undefined,
          undefined,
          undefined,
          FOOTBALL_LOOK[2],
        ),
      ],
    ]);
    const frameMaterial = createNoiseMaterial(
      SCREEN_FRAME[0],
      SCREEN_FRAME[1],
      perlin,
      noiseScale,
      undefined,
      GRAIN_ACROSS,
    );
    const glassMaterial = createNoiseMaterial(SCREEN_GLASS[0], SCREEN_GLASS[1], perlin, noiseScale);
    // The Interests shelves, in the planks' wood with the grain running along them.
    const shelfMaterial = createNoiseMaterial(
      SCREEN_FRAME[0],
      SCREEN_FRAME[1],
      perlin,
      noiseScale,
      undefined,
      GRAIN_ACROSS,
    );
    // The screens (and most of each frame) were exported facing into the monolith, so front-face culling
    // dropped them and the rock showed through. Drawing both sides fixes it; three flips the normal on the
    // back face, so they still light as if facing out.
    frameMaterial.side = THREE.DoubleSide;
    glassMaterial.side = THREE.DoubleSide;
    const pebbleMaterial = createPebbleMaterial(perlin, metalEnv, GLB_PEBBLE_COLOR, GLB_PEBBLE_UNIT);
    const swordLook = (kind: SwordKind) => {
      const [color, noise, stripes] = SWORD_LOOK[kind];
      const sheen = SWORD_SHEEN[kind] || undefined;
      return createNoiseMaterial(color, noise, perlin, noiseScale, undefined, undefined, stripes, undefined, sheen);
    };
    const swordMaterials: Record<SwordKind, THREE.Material> = {
      blade: swordLook("blade"),
      body: swordLook("body"),
      fitting: swordLook("fitting"),
      grip: swordLook("grip"),
    };
    const swordMaterial = (name: string) => {
      const kind = swordKind(name);
      return kind ? swordMaterials[kind] : undefined;
    };
    // The sword's circular guard was exported with its faces pointing inward; draw it from both sides.
    swordMaterials.fitting.side = THREE.DoubleSide;
    const tvMaterials = createTvMaterials(metalEnv);
    const tvMaterial = (name: string) => {
      const kind = tvKind(name);
      return kind ? tvMaterials[kind] : undefined;
    };
    const prefixMaterial = (name: string) =>
      swordMaterial(name) ??
      tvMaterial(name) ??
      (isInterestStand(name)
        ? shelfMaterial
        : name.startsWith("sframe")
        ? frameMaterial
        : name.startsWith("sdisplay")
          ? glassMaterial
          : isPebble(name)
            ? pebbleMaterial
            : undefined);
    const siteMaterial = (part: SitePart) => {
      const [color, noise, stripes] = SITE_LOOK[part];
      return createNoiseMaterial(color, noise, perlin, noiseScale, undefined, undefined, stripes);
    };
    const siteMaterials: Record<SitePart, THREE.Material> = {
      base: siteMaterial("base"),
      holder: siteMaterial("holder"),
      zigzag: siteMaterial("zigzag"),
      cone: siteMaterial("cone"),
      coneBase: siteMaterial("coneBase"),
    };
    const bambooMaterial = createNoiseMaterial(
      BAMBOO[0],
      BAMBOO[1],
      perlin,
      noiseScale,
      undefined,
      GRAIN_ALONG,
    );
    scene.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh &&
        obj.name !== GRASS_NAME &&
        obj.name !== DECAL_NAME &&
        !obj.userData.keepMaterial
      ) {
        const site = sitePart(obj.name);
        obj.material =
          obj.name === "Landscape"
            ? landscapeMaterial
            : (partMaterials[obj.name] ??
              prefixMaterial(obj.name) ??
              (site ? siteMaterials[site] : isBamboo(obj.name) ? bambooMaterial : material));
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.name === "Landscape") obj.layers.set(NO_CAVITY_LAYER);
      }
    });
    return () => {
      material.dispose();
      landscapeMaterial.dispose();
      Object.values(partMaterials).forEach((m) => m.dispose());
      Object.values(siteMaterials).forEach((m) => m.dispose());
      bambooMaterial.dispose();
      frameMaterial.dispose();
      glassMaterial.dispose();
      shelfMaterial.dispose();
      pebbleMaterial.dispose();
      Object.values(swordMaterials).forEach((m) => m.dispose());
      Object.values(tvMaterials).forEach((m) => m.dispose());
    };
  }, [scene, perlin, radius, edge, dpr, metalEnv]);

  const spinGroup = useMemo(() => groupMonolith(scene), [scene]);
  useMemo(() => groupSiteProps(scene), [scene]);
  const spin = useRef<Spin>({ target: null, controls: null, sound: null, jam: null });

  useLayoutEffect(() => resetSpin(spinGroup), [spinGroup]);

  const [worksOpen, setWorksOpen] = useState(false);
  // The works text list used to choose this; until the screens show works, the board keeps the first one.
  const selectedWork = 0;
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const syncWorks = () => {
    setWorksOpen(facesWorks(spin.current.target));
    setInterestsOpen(facesSpin(spin.current.target, INTERESTS_SPIN));
    setGamesOpen(facesSpin(spin.current.target, GAMES_SPIN));
  };

  const sideboard = useMemo(() => {
    const board = scene.getObjectByName(SIDEBOARD);
    return board instanceof THREE.Mesh ? board : null;
  }, [scene]);
  const kick = useFootball(scene, ready && !closing);
  const screenFocus = useScreenFocus(worksOpen && !closing);
  const interestFocus = useScreenFocus(interestsOpen && !closing);
  const interestLook = useCallback<Look>(
    (color, noise) => createNoiseMaterial(color, noise, perlin, NOISE_REPEAT / radius),
    [perlin, radius],
  );
  // Only the nearest hit counts, so a screen behind the monolith can't be clicked through it.
  const isScreenHit = (e: ThreeEvent<MouseEvent | PointerEvent>) =>
    worksOpen && !closing && isDisplay(e.object.name) && e.intersections[0]?.object === e.object;
  const onBallClick = (e: ThreeEvent<MouseEvent>) => {
    if (isScreenHit(e)) {
      e.stopPropagation();
      screenFocus.focus(e.object as THREE.Mesh);
      return;
    }
    if (e.object.name !== FOOTBALL) return;
    e.stopPropagation();
    kick(scene.worldToLocal(e.point.clone()));
  };
  const onBallHover = (over: boolean) => (e: ThreeEvent<PointerEvent>) => {
    const screen = over ? isScreenHit(e) : isDisplay(e.object.name);
    if (e.object.name !== FOOTBALL && !screen) return;
    document.body.style.cursor = over ? "pointer" : "";
  };
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const monolithMesh = useMemo(() => {
    const mesh = scene.getObjectByName("Monolith");
    return mesh instanceof THREE.Mesh ? mesh : null;
  }, [scene]);
  // Which sideboard item is selected; the view opens on About.
  const [navIndex, setNavIndex] = useState(0);
  const onNavigate = (index: number) => {
    if (UNDER_CONSTRUCTION) return jamGear(spin.current);
    setNavIndex(index);
    spinTo(spinGroup, spin.current, DEFAULT_SPIN + NAV_TURNS[index] * SPIN_STEP);
    syncWorks();
  };

  useEffect(() => {
    const current = spin.current;
    return () => {
      current.controls?.stop();
      if (current.jam !== null) window.clearTimeout(current.jam);
      stopGear(current, 0);
    };
  }, []);

  useLayoutEffect(() => {
    const objects = allParts(findBuildParts(scene));
    objects.forEach((obj) => (obj.visible = false));
    return () => objects.forEach((obj) => (obj.visible = true));
  }, [scene]);

  const build = useRef<Build | null>(null);

  useEffect(() => {
    getSound("metal");
  }, []);

  // Background chains: fade in once the scene is showing, fade out as it closes.
  const chains = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    const sound = getSound("chains");
    let id: number | null = null;
    const start = () => {
      id = sound.play();
      sound.fade(0, soundVolume("chains"), CHAINS_FADE_IN_MS, id);
      chains.current = id;
    };
    if (sound.state() === "loaded") start();
    else sound.once("load", start);
    return () => {
      sound.off("load", start);
      chains.current = null;
      if (id !== null) fadeOutSound("chains", id, 0);
    };
  }, [ready]);
  useEffect(() => {
    if (closing && chains.current !== null) fadeOutSound("chains", chains.current, CHAINS_FADE_OUT_MS);
  }, [closing]);

  const reducedMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  // Build parts start hidden, and three only compiles what's visible, so show them for the compile call.
  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    const hidden = allParts(findBuildParts(scene)).filter((obj) => !obj.visible);
    hidden.forEach((obj) => (obj.visible = true));
    const compiled = gl.compileAsync(scene, camera);
    hidden.forEach((obj) => (obj.visible = false));
    compiled
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) frame = requestAnimationFrame(() => loaded.current());
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [gl, camera, scene]);

  useEffect(() => {
    if (!ready) return;
    const parts = findBuildParts(scene);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      allParts(parts).forEach((obj) => (obj.visible = true));
      return;
    }
    const current = playBuild(parts, scene);
    build.current = current;
    return () => {
      build.current = null;
      current.restore();
    };
  }, [scene, ready]);

  useEffect(() => {
    if (!closing) return;
    const current = build.current;
    if (!current) {
      onClosed();
      return;
    }
    current.stop();
    return playTeardown(findBuildParts(scene), scene, current.home, onClosed);
  }, [closing, scene, onClosed]);

  return (
    <>
      {/* Low fill on purpose: anything the spotlight doesn't reach falls off toward black. */}
      <hemisphereLight args={["#f59587", "#ffbd8a", 0.35]} />
      <CameraLight radius={radius} />
      {monolithMesh && (
        <MonolithSpotlight
          monolith={monolithMesh}
          radius={radius}
          show={ready && !closing}
          delay={reducedMotion ? 0 : BUILD_END}
        />
      )}
      <TvPower
        group={spinGroup}
        show={ready && !closing}
        delay={reducedMotion ? 0 : BUILD_END}
        animated={!reducedMotion}
      />
      {/* Also playing a quarter turn on (Interests), where the TV faces the dragonslayer and lights it. */}
      <TvClips
        group={spinGroup}
        scene={scene}
        clips={TV_CLIPS}
        playing={(gamesOpen || interestsOpen) && !closing}
      />
      <Center rotateY={Math.PI}>
        <primitive
          object={scene}
          onClick={onBallClick}
          onPointerOver={onBallHover(true)}
          onPointerOut={onBallHover(false)}
        >
          <Grass root={scene} noiseMap={perlin} edge={edge} dpr={dpr} />
          <RockDecals root={scene} />
          {sideboard && <SideboardNav board={sideboard} selected={navIndex} onSelect={onNavigate} />}
          {monolithMesh && <MonolithTitle monolith={monolithMesh} />}
          {monolithMesh && (
            <MonolithPebbles monolith={monolithMesh} noiseMap={perlin} envMap={metalEnv} />
          )}
          {monolithMesh && <PlankLabels scene={scene} monolith={monolithMesh} />}
          <Scaffold scene={scene} />
          <Builder scene={scene} />
          {monolithMesh && <Sleeper monolith={monolithMesh} />}
          {ready && <Crane scene={scene} appearAt={reducedMotion ? 0 : BUILD_END} />}
          {monolithMesh && (
            <InterestShelves
              scene={scene}
              monolith={monolithMesh}
              look={interestLook}
              active={interestsOpen && !closing}
              onFocus={interestFocus.focusAt}
            />
          )}
          {SCREEN_VIDEOS.length > 0 && (
            <WorkScreens scene={scene} videos={SCREEN_VIDEOS} playing={worksOpen && !closing} />
          )}
          {monolithMesh && (
            <WorkBoard
              scene={scene}
              monolith={monolithMesh}
              open={worksOpen && !closing}
              work={WORKS[selectedWork]}
            />
          )}
        </primitive>
      </Center>
      {ready && !reducedMotion && !closing && <Wind delay={BUILD.grass.delay + BUILD.grass.duration} />}
    </>
  );
};

// Frames only what's above ground: anything buried (the sword's tip, the bottoms of rocks) is hidden by the
// landscape, so it mustn't push the camera back. The proxy is offset to the visible part's centre, since
// <Center> centres the scene on its full box, buried parts included.
const FramingProxy = () => {
  const scene = useRockScene();
  const { size, offset } = useMemo(() => {
    const full = new THREE.Box3().setFromObject(scene);
    const landscape = scene.getObjectByName("Landscape");
    const floor = landscape ? new THREE.Box3().setFromObject(landscape).min.y : full.min.y;
    const visible = full.clone();
    visible.min.y = Math.max(full.min.y, floor);
    return {
      size: visible.getSize(new THREE.Vector3()),
      offset: visible.getCenter(new THREE.Vector3()).sub(full.getCenter(new THREE.Vector3())),
    };
  }, [scene]);
  return (
    <mesh visible={false} position={offset}>
      <boxGeometry args={[size.x, size.y, size.z]} />
    </mesh>
  );
};

const FRAME_MARGIN = 1.2;
const MIN_PORTRAIT_SCALE = 0.55;

const Framing = () => {
  const aspect = useThree((state) => state.size.width / state.size.height);
  const margin = FRAME_MARGIN * Math.min(1, Math.max(aspect, MIN_PORTRAIT_SCALE));
  return (
    <Bounds fit clip observe margin={margin}>
      <FramingProxy />
    </Bounds>
  );
};

const CloseWhileLoading = ({ closing, onClosed }: RockProps) => {
  useEffect(() => {
    if (closing) onClosed();
  }, [closing, onClosed]);
  return null;
};

// Reports download progress (0-100) of everything three's loaders fetch.
const ProgressReporter = ({ onProgress }: { onProgress: (progress: number) => void }) => {
  const progress = useProgress((state) => state.progress);
  useEffect(() => onProgress(progress), [progress, onProgress]);
  return null;
};

type RockSceneProps = Partial<RockProps> &
  LoadProps & {
    onProgress?: (progress: number) => void;
    /** Black and white, except the TV's picture. */
    noir?: boolean;
  };

const RockScene = ({
  closing = false,
  onClosed = () => {},
  ready,
  onLoaded,
  onProgress,
  noir = false,
}: RockSceneProps) => (
  <>
    {onProgress && <ProgressReporter onProgress={onProgress} />}
    <Canvas
      shadows
      camera={{ position: [0, 0, 5], fov: 30 }}
      dpr={[1, 2]}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
      }}
    >
      <Suspense fallback={<CloseWhileLoading closing={closing} onClosed={onClosed} />}>
        <Framing />
        <Rock closing={closing} onClosed={onClosed} ready={ready} onLoaded={onLoaded} />
      </Suspense>
      <OrbitControls enablePan={false} enableZoom={false} enableRotate={false} makeDefault />
      <EffectComposer enableNormalPass multisampling={4}>
        <Cavity ridgeColor="#913a60" />
        <FilmGrain />
        {noir ? <Noir /> : null}
      </EffectComposer>
    </Canvas>
  </>
);

useGLTF.preload(ROCK_URL);
useTexture.preload(PERLIN_URL);

export default RockScene;
