"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { createPortal, type ThreeEvent } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { animate, type AnimationPlaybackControls } from "motion/react";

export const FONT_URL = "/fonts/AmaticSC-Bold.ttf";
// A muted parchment that takes the scene's light, with a faint glow of its own so it stays readable in
// the darker corners instead of shining flat on top of everything.
export const INK = "#c4ad88";
export const INK_HOVER = "#ead9b8";
const INK_GLOW = 0.28;

/** Lit text material: shaded by the scene's lights like the stone it's on, plus a little self-glow. */
export const InkMaterial = ({ color = INK }: { color?: string }) => (
  <meshLambertMaterial color={color} emissive={color} emissiveIntensity={INK_GLOW} />
);

/**
 * Keeps a label from overrunning the surface it's on: pass the room available (in the text's own units)
 * and it shrinks to fit once troika has laid it out.
 */
export const fitWidth = (max: number) => (mesh: THREE.Mesh) => {
  const bounds = (mesh as THREE.Mesh & { textRenderInfo?: { blockBounds: number[] } }).textRenderInfo
    ?.blockBounds;
  if (!bounds) return;
  const width = bounds[2] - bounds[0];
  mesh.scale.setScalar(width > max ? max / width : 1);
};

const FONT_SIZE = 0.56;
const LINE_GAP = 0.72;

// Order matters: each item turns the monolith to the matching face (see NAV_TURNS in RockScene).
export const NAV_ITEMS = ["About", "Works", "Games", "Interests"];

const lineY = (i: number) => ((NAV_ITEMS.length - 1) / 2 - i) * LINE_GAP;

// Selection box, in the style of the site's SelectFrame: a thin outline with a square handle on each
// corner. Sizes are in sideboard units.
const BOX_PAD_X = 0.16;
const BOX_HEIGHT = LINE_GAP * 0.78;
const BOX_LINE = 0.022;
const BOX_HANDLE = 0.075;
const BOX_LIFT = 0.004; // off the board, so it doesn't z-fight
const BOX_SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;

/** Outline + corner handles around (0, y), `width` wide; glides to new targets on a spring. */
const SelectionBox = ({ y, width }: { y: number; width: number }) => {
  const group = useRef<THREE.Group>(null);
  const top = useRef<THREE.Mesh>(null);
  const bottom = useRef<THREE.Mesh>(null);
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const handles = useRef<(THREE.Mesh | null)[]>([]);
  const current = useRef<{ y: number; width: number } | null>(null);

  useEffect(() => {
    const place = (cy: number, w: number) => {
      current.current = { y: cy, width: w };
      const h = BOX_HEIGHT;
      group.current?.position.set(0, cy, BOX_LIFT);
      top.current?.scale.set(w, BOX_LINE, 1);
      top.current?.position.set(0, h / 2, 0);
      bottom.current?.scale.set(w, BOX_LINE, 1);
      bottom.current?.position.set(0, -h / 2, 0);
      left.current?.scale.set(BOX_LINE, h, 1);
      left.current?.position.set(-w / 2, 0, 0);
      right.current?.scale.set(BOX_LINE, h, 1);
      right.current?.position.set(w / 2, 0, 0);
      handles.current.forEach((handle, i) =>
        handle?.position.set((i % 2 ? 1 : -1) * (w / 2), (i < 2 ? 1 : -1) * (h / 2), 0.001),
      );
    };
    const from = current.current;
    if (!from) {
      place(y, width);
      return;
    }
    const controls: AnimationPlaybackControls[] = [];
    let cy = from.y;
    let w = from.width;
    controls.push(animate(cy, y, { ...BOX_SPRING, onUpdate: (v) => place((cy = v), w) }));
    controls.push(animate(w, width, { ...BOX_SPRING, onUpdate: (v) => place(cy, (w = v)) }));
    return () => controls.forEach((c) => c.stop());
  }, [y, width]);

  const strip = (ref: React.RefObject<THREE.Mesh | null>) => (
    <mesh ref={ref} userData={{ keepMaterial: true }}>
      <planeGeometry args={[1, 1]} />
      <InkMaterial color={INK_HOVER} />
    </mesh>
  );

  return (
    <group ref={group}>
      {strip(top)}
      {strip(bottom)}
      {strip(left)}
      {strip(right)}
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            handles.current[i] = mesh;
          }}
          userData={{ keepMaterial: true }}
        >
          <planeGeometry args={[BOX_HANDLE, BOX_HANDLE]} />
          <InkMaterial color={INK_HOVER} />
        </mesh>
      ))}
    </group>
  );
};

type SideboardNavProps = {
  board: THREE.Mesh;
  /** Index into NAV_ITEMS of the face the monolith is turned to. */
  selected: number;
  onSelect: (index: number) => void;
};

const SideboardNav = ({ board, selected, onSelect }: SideboardNavProps) => {
  const [hovered, setHovered] = useState<number | null>(null);
  // Laid-out width of each label (after any fit-to-board shrink), so the box can hug the selected one.
  const [widths, setWidths] = useState<number[]>([]);
  const { face, room } = useMemo(() => {
    board.geometry.computeBoundingBox();
    const box = board.geometry.boundingBox!;
    const center = box.getCenter(new THREE.Vector3());
    return {
      face: new THREE.Vector3(box.max.x + 0.005, center.y, center.z),
      // Text runs along the board's z; keep a margin each side.
      room: (box.max.z - box.min.z) * 0.85,
    };
  }, [board]);
  const fit = useMemo(() => fitWidth(room), [room]);
  const onSync = (i: number) => (mesh: THREE.Mesh) => {
    fit(mesh);
    const bounds = (mesh as THREE.Mesh & { textRenderInfo?: { blockBounds: number[] } }).textRenderInfo
      ?.blockBounds;
    if (!bounds) return;
    const width = (bounds[2] - bounds[0]) * mesh.scale.x;
    setWidths((prev) => {
      if (Math.abs((prev[i] ?? 0) - width) < 1e-3) return prev;
      const next = [...prev];
      next[i] = width;
      return next;
    });
  };

  const hover = (index: number | null) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(index);
    document.body.style.cursor = index === null ? "" : "pointer";
  };

  return createPortal(
    <group position={face} rotation={[0, Math.PI / 2, 0]}>
      {NAV_ITEMS.map((label, i) => (
        <Text
          key={label}
          font={FONT_URL}
          fontSize={FONT_SIZE}
          position={[0, lineY(i), 0]}
          anchorX="center"
          anchorY="middle"
          color={hovered === i ? INK_HOVER : INK}
          userData={{ keepMaterial: true }}
          onSync={onSync(i)}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(i);
          }}
          onPointerOver={hover(i)}
          onPointerOut={hover(null)}
        >
          <InkMaterial color={hovered === i ? INK_HOVER : INK} />
          {label}
        </Text>
      ))}
      {widths[selected] !== undefined && (
        <SelectionBox y={lineY(selected)} width={widths[selected] + BOX_PAD_X * 2} />
      )}
    </group>,
    board,
  );
};

export default SideboardNav;
