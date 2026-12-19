"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { animate, type AnimationPlaybackControls } from "motion/react";
import type { TvClip } from "@/lib/games";
import { tvKind } from "./tv";
import { isSwordPart } from "./swordMaterials";

// How the TV changes channel: the clip fades to static, the static holds, then the next clip fades in.
const FADE_OUT = 0.15;
const STATIC_HOLD_MS = 600;
const FADE_IN = 0.25;

type Channel = {
  video: HTMLVideoElement;
  texture: THREE.VideoTexture;
  mix: number;
  scale: THREE.Vector2;
};

const pickSource = (video: HTMLVideoElement, clip: TvClip) =>
  video.canPlayType('video/mp4; codecs="avc1.42E01E"') ? clip.mp4 : clip.webm;

const tune = (channel: Channel, src: string) => {
  channel.video.src = src;
};

const setMix = (channel: Channel, mix: number) => {
  channel.mix = mix;
};

// The screen is square; crop the clip to fill it (cover).
const fitScreen = (channel: Channel) => {
  const { videoWidth, videoHeight } = channel.video;
  if (!videoWidth) return;
  const aspect = videoWidth / videoHeight;
  channel.scale.set(Math.min(1, 1 / aspect), Math.min(1, aspect));
};

const pushFrame = (channel: Channel, playing: boolean, screens: THREE.Mesh[]) => {
  const { video, texture } = channel;
  // VideoTexture's own frame callback dies when Strict Mode's remount resets the source; flag uploads here.
  if (playing && video.readyState >= video.HAVE_CURRENT_DATA) texture.needsUpdate = true;
  screens.forEach(({ material }) => {
    if (!(material instanceof THREE.ShaderMaterial) || !material.uniforms.clip) return;
    material.uniforms.clip.value = texture;
    material.uniforms.clipMix.value = channel.mix;
    (material.uniforms.clipScale.value as THREE.Vector2).copy(channel.scale);
  });
};

// The screen's glow spilling onto the dragonslayer when the TV turns to face it (a quarter turn on from the
// Games face). The sword's broad side faces the camera, so a beam straight out of the screen would only graze
// its edge; instead a point light sits between the two, pulled toward the camera, and fades with how squarely
// the screen faces the sword. Its color and flicker follow the clip.
const GLOW = { intensity: 30, distance: 7, decay: 1.5 };
// Where between the screen (0) and the sword (1) the light sits, and how far toward the camera.
const GLOW_ALONG = 0.45;
const GLOW_TOWARD_CAMERA = 0.9;
// Facing (cosine between the screen's normal and the way to the sword) where the glow starts and is full.
const FACING = [0.35, 0.85] as const;
// How often (in frames) the clip's average color is re-sampled for the glow.
const SAMPLE_EVERY = 4;

type Glow = {
  canvas: HTMLCanvasElement;
  color: THREE.Color;
  level: number;
  tick: number;
};

const createGlow = (): Glow => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  return { canvas, color: new THREE.Color("#ffffff"), level: 0.5, tick: 0 };
};

// Shrinks the current frame to 8x8 and averages it: the glow's color, and how bright the picture is.
const sampleGlow = (glow: Glow, video: HTMLVideoElement) => {
  if (glow.tick++ % SAMPLE_EVERY !== 0 || video.readyState < video.HAVE_CURRENT_DATA) return;
  const ctx = glow.canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.drawImage(video, 0, 0, 8, 8);
  const { data } = ctx.getImageData(0, 0, 8, 8);
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  const n = (data.length / 4) * 255;
  glow.color.setRGB(r / n, g / n, b / n, THREE.SRGBColorSpace);
  glow.level = Math.max(r, g, b) / n;
  // Normalise, so a dark scene dims the light instead of muddying its color.
  if (glow.level > 0) glow.color.multiplyScalar(1 / glow.level);
};

const SCREEN_OUT = new THREE.Vector3(-1, 0, 0);
const tmp = {
  front: new THREE.Vector3(),
  normal: new THREE.Vector3(),
  sword: new THREE.Vector3(),
  toSword: new THREE.Vector3(),
  toCamera: new THREE.Vector3(),
  box: new THREE.Box3(),
  part: new THREE.Box3(),
};

type Rig = { screen: THREE.Mesh; front: THREE.Vector3; sword: THREE.Mesh[] };

const lightUp = (
  light: THREE.PointLight | null,
  rig: Rig,
  camera: THREE.Camera,
  glow: Glow,
  channel: Channel,
  power: number,
) => {
  if (!light?.parent || rig.sword.length === 0) return;
  const { front, normal, sword, toSword, toCamera, box, part } = tmp;
  rig.screen.localToWorld(front.copy(rig.front));
  normal.copy(SCREEN_OUT).transformDirection(rig.screen.matrixWorld);
  box.makeEmpty();
  rig.sword.forEach((mesh) => box.union(part.setFromObject(mesh)));
  box.getCenter(sword);
  // Level: the TV only turns about the vertical, and the sword's middle sits well below the screen.
  toSword.subVectors(sword, front).setY(0).normalize();
  const facing = THREE.MathUtils.smoothstep(normal.dot(toSword), FACING[0], FACING[1]);
  toCamera.subVectors(camera.position, sword).normalize();
  light.position.lerpVectors(front, sword, GLOW_ALONG).addScaledVector(toCamera, GLOW_TOWARD_CAMERA);
  light.parent.worldToLocal(light.position);
  light.color.copy(glow.color);
  light.intensity = GLOW.intensity * facing * power * channel.mix * (0.35 + 0.65 * glow.level);
};

type TvClipsProps = {
  /** Holds the TV's parts (the monolith's spin group). */
  group: THREE.Object3D;
  /** The model's root, to find the dragonslayer the TV lights. */
  scene: THREE.Object3D;
  clips: TvClip[];
  /** Play now (the TV is in view, or facing the dragonslayer); otherwise the clip pauses where it is. */
  playing: boolean;
};

/** Plays `clips` in turn on the TV's screen, changing channel through a burst of its static. */
const TvClips = ({ group, scene, clips, playing }: TvClipsProps) => {
  const screens = useMemo(
    () =>
      group.children.filter(
        (obj): obj is THREE.Mesh => obj instanceof THREE.Mesh && tvKind(obj.name) === "screen",
      ),
    [group],
  );
  const channel = useMemo<Channel>(() => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const texture = new THREE.VideoTexture(video);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { video, texture, mix: 0, scale: new THREE.Vector2(1, 1) };
  }, []);
  const playingRef = useRef(playing);
  const glow = useMemo(() => createGlow(), []);
  const light = useRef<THREE.PointLight>(null);
  const screen = screens[0];
  // The middle of the screen's face (local -X), and the sword's meshes.
  const rig = useMemo<Rig | null>(() => {
    if (!screen) return null;
    screen.geometry.computeBoundingBox();
    const box = screen.geometry.boundingBox!;
    const center = box.getCenter(new THREE.Vector3());
    const sword: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && isSwordPart(obj.name)) sword.push(obj);
    });
    return { screen, front: new THREE.Vector3(box.min.x, center.y, center.z), sword };
  }, [screen, scene]);

  // Cycles through the clips: fade in when one has a frame, change channel when it ends.
  useEffect(() => {
    if (clips.length === 0) return;
    const { video } = channel;
    let index = 0;
    let fade: AnimationPlaybackControls | null = null;
    let hold = 0;
    const fadeTo = (to: number, duration: number, then?: () => void) => {
      fade?.stop();
      fade = animate(channel.mix, to, {
        duration,
        onUpdate: (v) => setMix(channel, v),
      });
      if (then) fade.finished.then(then);
    };
    const onData = () => {
      fitScreen(channel);
      if (playingRef.current) video.play().catch(() => undefined);
      fadeTo(1, FADE_IN);
    };
    const onEnded = () =>
      fadeTo(0, FADE_OUT, () => {
        hold = window.setTimeout(() => {
          index = (index + 1) % clips.length;
          tune(channel, pickSource(video, clips[index]));
        }, STATIC_HOLD_MS);
      });
    video.addEventListener("loadeddata", onData);
    video.addEventListener("ended", onEnded);
    tune(channel, pickSource(video, clips[index]));
    return () => {
      fade?.stop();
      window.clearTimeout(hold);
      video.removeEventListener("loadeddata", onData);
      video.removeEventListener("ended", onEnded);
      video.pause();
      video.removeAttribute("src");
      video.load();
      setMix(channel, 0);
    };
  }, [channel, clips]);

  useEffect(() => {
    playingRef.current = playing;
    if (playing && channel.video.readyState >= channel.video.HAVE_CURRENT_DATA) {
      channel.video.play().catch(() => undefined);
    } else if (!playing) channel.video.pause();
  }, [channel, playing]);

  useEffect(() => () => channel.texture.dispose(), [channel]);

  useFrame(({ camera }) => {
    pushFrame(channel, playing, screens);
    if (!rig) return;
    sampleGlow(glow, channel.video);
    const material = rig.screen.material;
    const power = material instanceof THREE.ShaderMaterial ? (material.uniforms.power.value as number) : 0;
    lightUp(light.current, rig, camera, glow, channel, power);
  });

  if (!rig) return null;
  return <pointLight ref={light} intensity={0} distance={GLOW.distance} decay={GLOW.decay} />;
};

export default TvClips;
