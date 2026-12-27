"use client";

import { useEffect, useRef } from "react";
import type { SkeuoSlug } from "@/lib/effects";

type Mount = (root: HTMLElement) => (() => void) | void;

// Each component is its own chunk, so a page only downloads the one it shows.
const LOADERS: Record<SkeuoSlug, () => Promise<{ default: Mount }>> = {
  "rocker-switch": () => import("@/skeuomorphic/rocker-switch/references/index.js"),
  "numbered-steps": () => import("@/skeuomorphic/numbered-steps/references/index.js"),
  "pickup-selector": () => import("@/skeuomorphic/pickup-selector/references/index.js"),
  "smiley-display": () => import("@/skeuomorphic/smiley-display/references/index.js"),
  "new-year-keyboard": () => import("@/skeuomorphic/new-year-keyboard/references/index.js"),
  "joystick-switch": () => import("@/skeuomorphic/joystick-switch/references/index.js"),
  "day-dial": () => import("@/skeuomorphic/day-dial/references/index.js"),
};

// The components are plain JavaScript that fills a root element, so they mount
// from an effect into an element React doesn't manage.
const SkeuoStage = ({ slug }: { slug: SkeuoSlug }) => {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const root = document.createElement("div");
    let cleanup: (() => void) | void;
    let gone = false;
    LOADERS[slug]()
      .then(({ default: mount }) => {
        if (gone) return;
        host.append(root);
        cleanup = mount(root);
      })
      .catch((error) => console.error(`Could not load "${slug}"`, error));
    return () => {
      gone = true;
      cleanup?.();
      root.remove();
    };
  }, [slug]);

  return (
    // Same height and background as the clips; the shading is lit for #f2f2f2.
    <div
      ref={hostRef}
      className="relative isolate flex h-[543px] items-center justify-center overflow-hidden rounded-2xl bg-[#f2f2f2] [word-spacing:normal]"
    />
  );
};

export default SkeuoStage;
