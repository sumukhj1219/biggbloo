"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { animate, type AnimationPlaybackControls } from "motion/react";

// The glass inside each screen frame. Blender duplicates come through as "sdisplay001", ...
export const isDisplay = (name: string) => name.startsWith("sdisplay");

// The display planes face out along their local +Y, with +X to the right and +Z down the screen.
const LOCAL_OUT = new THREE.Vector3(0, 1, 0);
// How much room to leave around a screen when the camera moves in on it (1 = edge to edge).
const FOCUS_MARGIN = 1.35;
const FOCUS_SPRING = { type: "spring", bounce: 0, duration: 0.9 } as const;

const coverFit = (texture: THREE.Texture) => {
  const { width, height } = texture.image as { width: number; height: number };
  const aspect = width / height;
  texture.repeat.set(Math.min(1, 1 / aspect), Math.min(1, aspect));
  texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
};

type WorkScreensProps = { scene: THREE.Object3D; images: string[] };

// Puts an image on every display, in name order, cycling through `images` if there are more screens.
export const WorkScreens = ({ scene, images }: WorkScreensProps) => {
  const textures = useTexture(images, (loaded) => {
    (Array.isArray(loaded) ? loaded : [loaded]).forEach((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      // glTF UVs put v = 0 at the top of the image.
      tex.flipY = false;
      coverFit(tex);
    });
  });
  const displays = useMemo(() => {
    const found: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && isDisplay(obj.name)) found.push(obj);
    });
    return found.sort((a, b) => a.name.localeCompare(b.name));
  }, [scene]);

  useLayoutEffect(() => {
    const materials = displays.map((mesh, i) => {
      const material = new THREE.MeshBasicMaterial({
        map: textures[i % textures.length],
        toneMapped: false,
        // Exported facing into the monolith like the frames, so the front would be culled (and unclickable).
        side: THREE.DoubleSide,
      });
      mesh.userData.keepMaterial = true;
      mesh.material = material;
      return material;
    });
    return () => materials.forEach((m) => m.dispose());
  }, [displays, textures]);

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

  const focus = (mesh: THREE.Mesh) => {
    if (!controls) return;
    if (!home.current) {
      home.current = { position: camera.position.clone(), target: controls.target.clone() };
    }
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    const center = mesh.localToWorld(box.getCenter(new THREE.Vector3()));
    const out = LOCAL_OUT.clone().transformDirection(mesh.matrixWorld);
    const scale = mesh.getWorldScale(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const half = (Math.max(size.x * scale.x, size.z * scale.z) * FOCUS_MARGIN) / 2;
    const vFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hFov = Math.atan(Math.tan(vFov) * camera.aspect);
    const distance = half / Math.tan(Math.min(vFov, hFov));
    fly({ position: center.clone().addScaledVector(out, distance), target: center });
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

  return { focus };
};
