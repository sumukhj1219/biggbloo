"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { createPortal, type ThreeEvent } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { FONT_URL, INK, InkMaterial, fitWidth } from "./SideboardNav";
import { INTERESTS, type Interest } from "@/lib/interests";

// The four shelves on the monolith's Interests face. Blender duplicates come through as "intrest-stand001", ...
export const INTEREST_STAND = "intrest-stand";
export const isInterestStand = (name: string) => name.startsWith(INTEREST_STAND);

/** Makes a material in the scene's grainy, flat-shaded look. */
export type Look = (color: string, noise: string) => THREE.Material;

// The shelves stick out along their local -Z, so that is where a frame's card faces.
const OUT = new THREE.Vector3(0, 0, -1);
// The card inside the frame, 4:3, and the frame's border and thickness around it.
const PICTURE = { width: 0.92, height: 0.69 };
const BORDER = 0.06;
const THICKNESS = 0.035;
const OUTER = { width: PICTURE.width + BORDER * 2, height: PICTURE.height + BORDER * 2 };
// Leaning back against the wall, top first. Kept small: the bottom shelf barely clears the monolith.
const LEAN = 0.06;
const WALL_GAP = 0.01;
// The sideboard's light wood, so the border stands apart from the dark card.
const FRAME_COLOR: [string, string] = ["#d9a066", "#c98f57"];

// The interest's name, in the sideboard's ink and font, on a dark card.
const CARD_COLOR = "#1c1b20";
const NAME_SIZE = 0.32;
// Long names shrink to fit the card, with a margin.
const fitName = fitWidth(PICTURE.width * 0.85);

const ONE = new THREE.Vector3(1, 1, 1);
const PROBE_MATERIAL = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

/**
 * Where the monolith's wall is behind a shelf, as a z in the shelf's own frame. The face tapers, so the shelves
 * clear it by less the lower they sit. Rays go in from the shelf's front just above its top, across the frame's
 * width; the nearest hit wins. Worked out from the parts' rest transforms (scale ignored), so it holds while the
 * build has the shelf popped to nothing.
 */
const findWall = (shelf: THREE.Mesh, monolith: THREE.Mesh, front: number, top: number, x: number) => {
  const shelfMatrix = new THREE.Matrix4().compose(shelf.position, shelf.quaternion, ONE);
  const monolithMatrix = new THREE.Matrix4().compose(monolith.position, monolith.quaternion, monolith.scale);
  const toMonolith = monolithMatrix.clone().invert().multiply(shelfMatrix);
  const toShelf = toMonolith.clone().invert();
  const probe = new THREE.Mesh(monolith.geometry, PROBE_MATERIAL);
  const raycaster = new THREE.Raycaster();
  const inward = new THREE.Vector3(0, 0, 1).transformDirection(toMonolith);
  let wall = Infinity;
  for (const dx of [-0.45, 0, 0.45]) {
    for (const dy of [0.03, 0.35, 0.7]) {
      raycaster.set(new THREE.Vector3(x + dx, top + dy, front - 0.5).applyMatrix4(toMonolith), inward);
      const hit = raycaster.intersectObject(probe, false)[0];
      if (hit) wall = Math.min(wall, hit.point.applyMatrix4(toShelf).z);
    }
  }
  return Number.isFinite(wall) ? wall : null;
};

type ShelfProps = {
  shelf: THREE.Mesh;
  monolith: THREE.Mesh;
  interest: Interest;
  frame: THREE.Material;
  active: boolean;
  onFocus: (center: THREE.Vector3, out: THREE.Vector3, half: number) => void;
};

const Shelf = ({ shelf, monolith, interest, frame, active, onFocus }: ShelfProps) => {
  const group = useRef<THREE.Group>(null);
  const place = useMemo(() => {
    shelf.geometry.computeBoundingBox();
    const box = shelf.geometry.boundingBox!;
    const center = box.getCenter(new THREE.Vector3());
    const wall = findWall(shelf, monolith, box.min.z, box.max.y, center.x);
    // The top leans back the most; it stops just short of the wall. Failing a hit, centered on the shelf.
    const reach = THICKNESS / 2 + OUTER.height * Math.sin(LEAN);
    const z = wall === null ? center.z : wall - WALL_GAP - reach;
    return { x: center.x, y: box.max.y, z };
  }, [shelf, monolith]);

  // Only the nearest hit counts, so a frame can't be clicked through the monolith.
  const isHit = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    let obj: THREE.Object3D | null = e.intersections[0]?.object ?? null;
    while (obj && obj !== group.current) obj = obj.parent;
    return active && obj !== null;
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isHit(e) || !group.current) return;
    e.stopPropagation();
    const box = new THREE.Box3().setFromObject(group.current);
    const size = box.getSize(new THREE.Vector3());
    onFocus(
      box.getCenter(new THREE.Vector3()),
      OUT.clone().transformDirection(shelf.matrixWorld),
      Math.max(size.x, size.y) / 2,
    );
  };
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    if (isHit(e)) document.body.style.cursor = "pointer";
  };
  const onOut = () => {
    document.body.style.cursor = "";
  };

  return createPortal(
    <group ref={group} position={[place.x, 0, 0]} onClick={onClick} onPointerOver={onOver} onPointerOut={onOut}>
      {/* Pivot at the frame's bottom edge, so the lean tips its top back toward the wall (+Z). */}
      <group position={[0, place.y, place.z]} rotation={[LEAN, 0, 0]}>
        <mesh
          material={frame}
          position={[0, OUTER.height / 2, 0]}
          castShadow
          receiveShadow
          userData={{ keepMaterial: true }}
        >
          <boxGeometry args={[OUTER.width, OUTER.height, THICKNESS]} />
        </mesh>
        {/* Faces -Z, out of the shelf. */}
        <mesh
          position={[0, OUTER.height / 2, -THICKNESS / 2 - 0.002]}
          rotation={[0, Math.PI, 0]}
          userData={{ keepMaterial: true }}
        >
          <planeGeometry args={[PICTURE.width, PICTURE.height]} />
          <meshBasicMaterial color={CARD_COLOR} />
        </mesh>
        <Text
          font={FONT_URL}
          fontSize={NAME_SIZE}
          position={[0, OUTER.height / 2, -THICKNESS / 2 - 0.006]}
          rotation={[0, Math.PI, 0]}
          anchorX="center"
          anchorY="middle"
          color={INK}
          userData={{ keepMaterial: true }}
          onSync={fitName}
        >
          <InkMaterial />
          {interest.name}
        </Text>
      </group>
    </group>,
    shelf,
  );
};

type InterestShelvesProps = {
  scene: THREE.Object3D;
  monolith: THREE.Mesh;
  look: Look;
  /** The Interests face is showing, so the frames can be clicked. */
  active: boolean;
  onFocus: ShelfProps["onFocus"];
};

/** A frame per interest on the Interests face's shelves, top shelf first, showing its name. */
const InterestShelves = ({ scene, monolith, look, active, onFocus }: InterestShelvesProps) => {
  const frame = useMemo(() => look(...FRAME_COLOR), [look]);
  useEffect(() => () => frame.dispose(), [frame]);
  const shelves = useMemo(() => {
    const found: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && isInterestStand(obj.name)) found.push(obj);
    });
    return found.sort((a, b) => b.position.y - a.position.y).slice(0, INTERESTS.length);
  }, [scene]);
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  return shelves.map((shelf, i) => (
    <Shelf
      key={shelf.uuid}
      shelf={shelf}
      monolith={monolith}
      interest={INTERESTS[i]}
      frame={frame}
      active={active}
      onFocus={onFocus}
    />
  ));
};

export default InterestShelves;
