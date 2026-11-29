"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { createPortal, useFrame } from "@react-three/fiber";
import { Decal, useTexture } from "@react-three/drei";
import { NO_CAVITY_LAYER } from "./CavityEffect";

export const DECAL_NAME = "Decal";

const DECAL_URLS = ["/decals/threejs-1.svg"];
const DECAL_FILL = 0.65;
const MIN_FACING = 0.4;
const MAX_SLOPE = 0.6;
const MIN_SCORE = 0.2;
const EXCLUDED = ["Landscape", "Grass", DECAL_NAME];

type Placement = {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  /** Outward face normal, in the rock's space. */
  normal: THREE.Vector3;
  size: number;
};

// The logo glows: a soft halo of its own outline spills onto the rock around it, and a small light in
// front of it actually lights the rock and the pebbles. Both flash in irregular bursts.
// Same warm white as the spotlight on the monolith, so the logo's light reads as part of the scene's.
const GLOW_COLOR = "#fff6e8";
// The logo reads as a light marking in the rock rather than a sticker on it: a pale tint of the rock's own
// coral, partly see-through so the rock's grain and shading come through the lines.
const LOGO_COLOR = "#ffd9cc";
const LOGO_OPACITY = 0.75;
// The lines glow a little on top of being lit: from GLOW_MIN at rest up to GLOW_MAX at a flash's peak.
const GLOW_MIN = 0.15;
const GLOW_MAX = 0.6;
// The halo stays faint so it fades into the surrounding light instead of ending in a visible rim.
const HALO_OPACITY = 0.55;
const HALO_SCALE = 2.1;
const HALO_TEXTURE = 512;
const HALO_BLUR = 24; // px at HALO_TEXTURE
const LIGHT_OUT = 0.35; // how far in front of the face the light sits, in rock units
const LIGHT_RANGE = 3;
const LIGHT_PEAK = 3.5;
const IDLE = 0.18; // the faint glow between flashes
const STEADY = 0.5; // reduced motion: a constant glow, no flashing
const FLASH_DECAY = 0.09; // seconds for a flash to fall to ~37%
const BURST_GAP: [number, number] = [3, 7]; // seconds between bursts
const BURST_FLASHES: [number, number] = [1, 2];
const FLASH_GAP: [number, number] = [0.06, 0.16]; // seconds between flashes in a burst

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/** The logo's outline, blurred into a glow, padded so it can sit under a larger halo decal. */
const haloTexture = (image: CanvasImageSource) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = HALO_TEXTURE;
  const ctx = canvas.getContext("2d")!;
  const inner = HALO_TEXTURE / HALO_SCALE;
  const offset = (HALO_TEXTURE - inner) / 2;
  ctx.filter = `blur(${HALO_BLUR}px)`;
  // Stacking a few blurred copies thickens the glow near the lines.
  for (let i = 0; i < 3; i++) ctx.drawImage(image, offset, offset, inner, inner);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/**
 * Flash level 0..1: a faint idle glow, then every few seconds a burst of 2-4 sharp flashes that each die
 * off fast, at irregular spacing, so it reads as sparking, not as a regular blink.
 */
const useFlash = () => {
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const state = useRef({ next: 0.8, flashes: [] as { at: number; peak: number }[] });
  const level = useRef(still ? STEADY : IDLE);
  useFrame(({ clock }) => {
    if (still) return;
    const t = clock.elapsedTime;
    const s = state.current;
    if (t >= s.next) {
      const count = Math.round(between(BURST_FLASHES));
      let at = t;
      for (let i = 0; i < count; i++) {
        s.flashes.push({ at, peak: 0.35 + Math.random() * 0.25 });
        at += between(FLASH_GAP);
      }
      s.next = at + between(BURST_GAP);
    }
    s.flashes = s.flashes.filter(({ at }) => t - at < FLASH_DECAY * 8);
    const flash = s.flashes.reduce(
      (sum, { at, peak }) => (t >= at ? sum + peak * Math.exp(-(t - at) / FLASH_DECAY) : sum),
      0,
    );
    level.current = Math.min(1, IDLE + flash);
  });
  return level;
};

type GlowProps = { placement: Placement; map: THREE.Texture; scale: [number, number, number] };

const LogoGlow = ({ placement, map, scale }: GlowProps) => {
  const { mesh, position, rotation, normal } = placement;
  const halo = useMemo(() => haloTexture(map.image as CanvasImageSource), [map]);
  useEffect(() => () => halo.dispose(), [halo]);
  const logoMaterial = useRef<THREE.MeshLambertMaterial>(null);
  const haloMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const level = useFlash();
  const lightAt = useMemo(
    () => position.clone().addScaledVector(normal, LIGHT_OUT / mesh.scale.x),
    [position, normal, mesh],
  );

  useFrame(() => {
    const l = level.current;
    if (logoMaterial.current) logoMaterial.current.emissiveIntensity = THREE.MathUtils.lerp(GLOW_MIN, GLOW_MAX, l);
    if (haloMaterial.current) haloMaterial.current.opacity = HALO_OPACITY * l;
    if (light.current) light.current.intensity = LIGHT_PEAK * l * l;
  });

  return createPortal(
    <>
      <Decal
        name={DECAL_NAME}
        position={position}
        rotation={rotation}
        scale={scale}
        receiveShadow
        onUpdate={(self: THREE.Object3D) => self.layers.set(NO_CAVITY_LAYER)}
      >
        {/* Lit like the rock it's on, plus its own glow in the lines (emissiveMap), so it sits in the
            scene's light rather than as flat white pasted on top. */}
        <meshLambertMaterial
          ref={logoMaterial}
          map={map}
          color={LOGO_COLOR}
          emissive={LOGO_COLOR}
          emissiveMap={map}
          emissiveIntensity={GLOW_MIN}
          opacity={LOGO_OPACITY}
          transparent
          depthTest
          polygonOffset
          polygonOffsetFactor={-10}
        />
      </Decal>
      <Decal
        name={DECAL_NAME}
        position={position}
        rotation={rotation}
        scale={scale.map((v) => v * HALO_SCALE) as [number, number, number]}
        onUpdate={(self: THREE.Object3D) => self.layers.set(NO_CAVITY_LAYER)}
      >
        <meshBasicMaterial
          ref={haloMaterial}
          map={halo}
          color={GLOW_COLOR}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          polygonOffset
          polygonOffsetFactor={-8}
        />
      </Decal>
      {/* Always present (at zero intensity when idle) so the light count, and every shader, never changes. */}
      <pointLight
        ref={light}
        position={lightAt}
        color={GLOW_COLOR}
        intensity={0}
        distance={LIGHT_RANGE / mesh.scale.x}
        decay={2}
      />
    </>,
    mesh,
  );
};

const isUniform = (s: THREE.Vector3) =>
  Math.abs(s.x - s.y) < 1e-3 && Math.abs(s.y - s.z) < 1e-3;

type Face = { normal: THREE.Vector3; area: number; centroid: THREE.Vector3 };

const visibleFaces = (
  mesh: THREE.Mesh,
  camera: THREE.Vector3,
  accept: (face: Face) => boolean,
) => {
  const position = mesh.geometry.attributes.position;
  const index = mesh.geometry.index;
  const count = index ? index.count : position.count;
  const vertex = (i: number) =>
    new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i);

  const faces: Face[] = [];
  for (let i = 0; i < count; i += 3) {
    const a = vertex(i);
    const b = vertex(i + 1);
    const c = vertex(i + 2);
    const cross = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const area = cross.length() / 2;
    if (area < 1e-6) continue;
    const normal = cross.normalize();
    const centroid = a.add(b).add(c).divideScalar(3);
    const face = faces.find((f) => f.normal.dot(normal) > 0.995);
    if (face) {
      face.centroid.multiplyScalar(face.area).addScaledVector(centroid, area);
      face.area += area;
      face.centroid.divideScalar(face.area);
    } else {
      faces.push({ normal, area, centroid });
    }
  }

  const toLocal = mesh.matrix.clone().invert();
  const cameraLocal = camera.clone().applyMatrix4(toLocal);
  return faces.flatMap((face) => {
    const facing = face.normal.dot(cameraLocal.clone().sub(face.centroid).normalize());
    if (facing < MIN_FACING || !accept(face)) return [];
    return [{ ...face, score: face.area * facing }];
  });
};

const findPlacements = (root: THREE.Object3D, count: number) => {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
  const camera = center.clone().add(new THREE.Vector3(0, 0, radius * 3));
  const cameraWorld = root.localToWorld(camera.clone());

  const occluders: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !EXCLUDED.includes(obj.name)) occluders.push(obj);
  });
  const raycaster = new THREE.Raycaster();
  const unblocked = (mesh: THREE.Mesh, point: THREE.Vector3) => {
    const target = mesh.localToWorld(point.clone());
    const dir = target.clone().sub(cameraWorld);
    const distance = dir.length();
    raycaster.set(cameraWorld, dir.normalize());
    const [hit] = raycaster.intersectObjects(occluders, false);
    return hit?.object === mesh && Math.abs(hit.distance - distance) < radius * 0.02;
  };

  const candidates: (Placement & { score: number })[] = [];
  root.children.forEach((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.name.startsWith("small-rock")) return;
    if (!isUniform(obj.scale)) return;
    const toRoot = obj.quaternion;
    const faces = visibleFaces(
      obj,
      camera,
      (f) =>
        Math.abs(f.normal.clone().applyQuaternion(toRoot).y) < MAX_SLOPE &&
        unblocked(obj, f.centroid),
    );
    faces.forEach((face) => {
      const orient = new THREE.Object3D();
      orient.up.set(0, 1, 0).applyQuaternion(obj.quaternion.clone().invert());
      orient.position.copy(face.centroid);
      orient.lookAt(face.centroid.clone().add(face.normal));
      orient.rotateZ(Math.PI);
      orient.rotateY(Math.PI);

      candidates.push({
        mesh: obj,
        position: face.centroid,
        rotation: orient.rotation.clone(),
        normal: face.normal.clone(),
        size: Math.sqrt(face.area) * DECAL_FILL,
        score: face.score,
      });
    });
  });
  const ranked = candidates
    .filter((c) => c.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score);
  const rank = new Map<THREE.Mesh, number>();
  const spread = ranked
    .map((c) => {
      const n = rank.get(c.mesh) ?? 0;
      rank.set(c.mesh, n + 1);
      return { c, n };
    })
    .sort((a, b) => a.n - b.n || b.c.score - a.c.score)
    .map(({ c }) => c);
  return spread.slice(0, count);
};

const RockDecals = ({ root }: { root: THREE.Object3D }) => {
  const textures = useTexture(DECAL_URLS, (loaded) => {
    (Array.isArray(loaded) ? loaded : [loaded]).forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
    });
  });
  const placements = useMemo(() => findPlacements(root, DECAL_URLS.length), [root]);

  return placements.map((placement, i) => {
    const { mesh, size } = placement;
    const map = textures[i];
    const image = map.image as { width: number; height: number };
    const aspect = image.width / image.height;
    const scale: [number, number, number] = [
      size * Math.min(1, aspect),
      size * Math.min(1, 1 / aspect),
      size,
    ];
    return <LogoGlow key={`${mesh.uuid}-${i}`} placement={placement} map={map} scale={scale} />;
  });
};

useTexture.preload(DECAL_URLS);

export default RockDecals;
