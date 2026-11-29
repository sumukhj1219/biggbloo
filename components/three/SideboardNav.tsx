"use client";

import { useMemo, useState } from "react";
import * as THREE from "three";
import { createPortal, type ThreeEvent } from "@react-three/fiber";
import { Text } from "@react-three/drei";

export const FONT_URL = "/fonts/AmaticSC-Bold.ttf";
export const INK = "#f0dcba";
export const INK_HOVER = "#fff6e6";
const FONT_SIZE = 0.56;
const LINE_GAP = 0.72;

// Order matters: each item turns the monolith to the matching face (see NAV_TURNS in RockScene).
export const NAV_ITEMS = ["About", "Works", "Games", "Interests"];

type SideboardNavProps = {
  board: THREE.Mesh;
  onSelect: (index: number) => void;
};

const SideboardNav = ({ board, onSelect }: SideboardNavProps) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const face = useMemo(() => {
    board.geometry.computeBoundingBox();
    const box = board.geometry.boundingBox!;
    const center = box.getCenter(new THREE.Vector3());
    return new THREE.Vector3(box.max.x + 0.005, center.y, center.z);
  }, [board]);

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
          position={[0, ((NAV_ITEMS.length - 1) / 2 - i) * LINE_GAP, 0]}
          anchorX="center"
          anchorY="middle"
          color={hovered === i ? INK_HOVER : INK}
          userData={{ keepMaterial: true }}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(i);
          }}
          onPointerOver={hover(i)}
          onPointerOut={hover(null)}
        >
          {label}
        </Text>
      ))}
    </group>,
    board,
  );
};

export default SideboardNav;
