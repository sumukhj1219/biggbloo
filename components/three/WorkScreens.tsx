"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { animate, type AnimationPlaybackControls } from "motion/react";

// The glass inside each screen frame. Blender duplicates come through as "sdisplay001", ...
export const isDisplay = (name: string) => name.startsWith("sdisplay");

// The display planes face out along their local +Y, with +X to the right and +Z down the screen.
const LOCAL_OUT = new THREE.Vector3(0, 1, 0);
// How much room to leave around a screen when the camera moves in on it (1 = edge to edge).
const FOCUS_MARGIN = 1.35;
const FOCUS_SPRING = { type: "spring", bounce: 0, duration: 0.9 } as const;

// Crops the video to fill the screen, like object-fit: cover. Waits for the first frame to know its size.
const coverFit = (texture: THREE.VideoTexture, screenAspect: number) => {
  const video = texture.image as HTMLVideoElement;
  if (!video.videoWidth) return;
  const fit = video.videoWidth / video.videoHeight / screenAspect;
  texture.repeat.set(Math.min(1, 1 / fit), Math.min(1, fit));
  texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
};

// The display's width (local X) over its height (local Z), including the node's own scale.
const screenAspect = (mesh: THREE.Mesh) => {
  mesh.geometry.computeBoundingBox();
  const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
  const width = size.x * Math.abs(mesh.scale.x);
  const height = size.z * Math.abs(mesh.scale.z);
  return height > 0 ? width / height : 1;
};

type WorkScreensProps = { scene: THREE.Object3D; videos: string[]; playing: boolean };

// Puts a looping, muted video on every display, in name order, cycling through `videos` if there are
// more screens. The clips only play while `playing` (the Works face is showing).
export const WorkScreens = ({ scene, videos, playing }: WorkScreensProps) => {
  const displays = useMemo(() => {
    const found: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && isDisplay(obj.name)) found.push(obj);
    });
    return found.sort((a, b) => a.name.localeCompare(b.name));
  }, [scene]);

  // One <video> per display, so screens sharing a clip can each be cropped to their own shape.
  const clips = useMemo(
    () =>
      displays.map((mesh) => {
        const video = document.createElement("video");
        video.crossOrigin = "anonymous";
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = "auto";
        const texture = new THREE.VideoTexture(video);
        texture.colorSpace = THREE.SRGBColorSpace;
        // glTF UVs put v = 0 at the top of the image.
        texture.flipY = false;
        const aspect = screenAspect(mesh);
        video.addEventListener("loadedmetadata", () => coverFit(texture, aspect));
        return { video, texture };
      }),
    [displays],
  );

  // Sources are set here, not in the memo, so Strict Mode's unmount/remount reloads them after the cleanup.
  useEffect(() => {
    clips.forEach(({ video }, i) => {
      video.src = videos[i % videos.length];
    });
    return () =>
      clips.forEach(({ video }) => {
        video.pause();
        video.removeAttribute("src");
        video.load();
      });
  }, [clips, videos]);
  useEffect(() => () => clips.forEach(({ texture }) => texture.dispose()), [clips]);

  useEffect(() => {
    clips.forEach(({ video }) => {
      if (playing && video.src) video.play().catch(() => undefined);
      else video.pause();
    });
  }, [clips, videos, playing]);

  // VideoTexture uploads off the video's frame callback, which a src reset (Strict Mode's remount) cancels,
  // leaving the screens black. Flag each playing clip for upload every frame instead, as WorkBoard does.
  useFrame(() => {
    if (!playing) return;
    clips.forEach(({ video, texture }) => {
      if (video.readyState >= video.HAVE_CURRENT_DATA) texture.needsUpdate = true;
    });
  });

  useLayoutEffect(() => {
    const materials = displays.map((mesh, i) => {
      const material = new THREE.MeshBasicMaterial({
        map: clips[i].texture,
        toneMapped: false,
        // Exported facing into the monolith like the frames, so the front would be culled (and unclickable).
        side: THREE.DoubleSide,
      });
      mesh.userData.keepMaterial = true;
      mesh.material = material;
      return material;
    });
    return () => materials.forEach((m) => m.dispose());
  }, [displays, clips]);

  return null;
};

type View = { position: THREE.Vector3; target: THREE.Vector3 };

/**
 * Moves the camera in front of a display and back again. `focus(mesh)` flies to it, remembering where the
 * camera was the first time; Escape, or `active` turning false (the monolith spun away), flies back there.
 */
export const useScreenFocus = (active: boolean) => {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const controls = useThree((state) => state.controls) as unknown as {
    target: THREE.Vector3;
    update: () => void;
  } | null;
  const home = useRef<View | null>(null);
  const flight = useRef<AnimationPlaybackControls | null>(null);

  const fly = (to: View, onDone?: () => void) => {
    if (!controls) return;
    flight.current?.stop();
    const from: View = { position: camera.position.clone(), target: controls.target.clone() };
    const controlsNow = animate(0, 1, {
      ...FOCUS_SPRING,
      onUpdate: (t) => {
        camera.position.lerpVectors(from.position, to.position, t);
        controls.target.lerpVectors(from.target, to.target, t);
        controls.update();
      },
    });
    flight.current = controlsNow;
    controlsNow.finished.then(() => {
      if (flight.current !== controlsNow) return;
      flight.current = null;
      onDone?.();
    });
  };

  // Flies to look at `center` from along `out`, far enough back to frame something `half` units across.
  const focusAt = (center: THREE.Vector3, out: THREE.Vector3, half: number) => {
    if (!controls) return;
    if (!home.current) {
      home.current = { position: camera.position.clone(), target: controls.target.clone() };
    }
    const vFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hFov = Math.atan(Math.tan(vFov) * camera.aspect);
    const distance = (half * FOCUS_MARGIN) / Math.tan(Math.min(vFov, hFov));
    fly({ position: center.clone().addScaledVector(out, distance), target: center.clone() });
  };

  const focus = (mesh: THREE.Mesh) => {
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    const center = mesh.localToWorld(box.getCenter(new THREE.Vector3()));
    const out = LOCAL_OUT.clone().transformDirection(mesh.matrixWorld);
    const scale = mesh.getWorldScale(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    focusAt(center, out, Math.max(size.x * scale.x, size.z * scale.z) / 2);
  };

  const reset = () => {
    const back = home.current;
    if (!back) return;
    fly(back, () => {
      if (home.current === back) home.current = null;
    });
  };

  const resetRef = useRef(reset);
  useLayoutEffect(() => {
    resetRef.current = reset;
  });

  useEffect(() => {
    // Captured before the navbar's Escape (which closes the scene), and swallowed only while zoomed in,
    // so the first Escape backs out of a screen and the next one closes as before.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !home.current) return;
      e.stopImmediatePropagation();
      resetRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      flight.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!active) resetRef.current();
  }, [active]);

  return { focus, focusAt };
};
