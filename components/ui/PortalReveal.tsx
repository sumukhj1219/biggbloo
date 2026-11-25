"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { animate } from "motion/react";

const RED = "#d0351e";
/** Glow along the hole's rim, and the brighter line at its very edge. */
const GLOW = "#ffc95c";
const EDGE = "#fff1d2";
const DURATION = 1.7;
/** Points around the rim; enough that the ragged edge stays smooth at full size. */
const RIM_POINTS = 240;
/** Repeatable pseudo-random numbers in [0, 1). */
const random = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
/** Embers: fixed angles and speeds, drifting outward off the rim and fading as they go. */
const EMBERS = (() => {
  const rand = random(42);
  return Array.from({ length: 70 }, () => ({
    angle: rand() * Math.PI * 2,
    speed: 0.4 + rand() * 0.9,
    size: 0.6 + rand() * 1.6,
    phase: rand(),
  }));
})();

/**
 * How far the rim reaches at `angle`, as a share of the base radius: layered waves at different
 * scales, each drifting over time, so the edge is organic and keeps moving as it tears open.
 */
const ragged = (angle: number, t: number) =>
  1 +
  0.09 * Math.sin(3 * angle + 0.7 + t * 1.3) +
  0.05 * Math.sin(7 * angle + 2.1 - t * 2.2) +
  0.03 * Math.sin(13 * angle + 4.2 + t * 3.1) +
  0.018 * Math.sin(29 * angle + 1.1 - t * 4.7) +
  0.01 * Math.sin(57 * angle + 3.3 + t * 6.3);

/**
 * A full-screen red layer that, once `open`, tears a ragged, glowing hole from `origin` (an
 * element whose centre it opens from, else the screen centre) and grows it past the screen's
 * corners, revealing what's underneath — a portal. `onOpened` fires when nothing is left.
 */
const PortalReveal = ({
  open,
  origin,
  onOpened,
  className,
}: {
  open: boolean;
  origin?: RefObject<Element | null>;
  onOpened?: () => void;
  className?: string;
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  /** 0 = closed (solid red), 1 = fully open. */
  const amount = useRef(0);
  const centre = useRef<{ x: number; y: number } | null>(null);
  const onOpenedRef = useRef(onOpened);
  useEffect(() => {
    onOpenedRef.current = onOpened;
  }, [onOpened]);

  const draw = (time: number) => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, w, h);

    const k = amount.current;
    if (k <= 0) return;
    const { x: cx, y: cy } = centre.current ?? { x: w / 2, y: h / 2 };
    // Far enough that even the rim's deepest dips clear the farthest corner.
    const far = Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy));
    const R = k * far * 1.35;
    const t = time / 1000;

    const rim = new Path2D();
    for (let i = 0; i <= RIM_POINTS; i++) {
      const a = (i / RIM_POINTS) * Math.PI * 2;
      const r = R * ragged(a, t);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) rim.moveTo(x, y);
      else rim.lineTo(x, y);
    }
    rim.closePath();

    // Cut the hole.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fill(rim);

    // Glowing rim: a wide warm glow, then a thin bright edge. Fades out as the hole leaves the screen.
    ctx.globalCompositeOperation = "source-over";
    const fade = 1 - Math.max(0, (k - 0.75) / 0.25);
    ctx.globalAlpha = fade;
    ctx.shadowColor = GLOW;
    ctx.shadowBlur = 28;
    ctx.strokeStyle = GLOW;
    ctx.lineWidth = 5;
    ctx.stroke(rim);
    ctx.shadowBlur = 8;
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.6;
    ctx.stroke(rim);

    // Embers drifting off the rim into the red.
    ctx.shadowBlur = 10;
    ctx.fillStyle = EDGE;
    for (const e of EMBERS) {
      const life = (t * e.speed * 0.8 + e.phase) % 1;
      const r = R * ragged(e.angle, t) + life * 60 * e.speed;
      ctx.globalAlpha = fade * (1 - life) * 0.9;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(e.angle) * r, cy + Math.sin(e.angle) * r, e.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  };

  // Paint the solid red before the first browser paint, so nothing underneath flashes through.
  useLayoutEffect(() => {
    draw(performance.now());
    const el = canvas.current;
    if (!el) return;
    const resize = new ResizeObserver(() => draw(performance.now()));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const el = canvas.current;
    const box = origin?.current?.getBoundingClientRect();
    const own = el?.getBoundingClientRect();
    if (box && own) centre.current = { x: box.left + box.width / 2 - own.left, y: box.top + box.height / 2 - own.top };

    let frame = 0;
    const loop = (time: number) => {
      draw(time);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    // Slow to start, as if it has to tear through, then rushing outwards.
    const controls = animate(0, 1, {
      duration: DURATION,
      ease: [0.7, 0, 0.25, 1],
      onUpdate: (v) => (amount.current = v),
      onComplete: () => {
        cancelAnimationFrame(frame);
        onOpenedRef.current?.();
      },
    });
    return () => {
      controls.stop();
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return <canvas ref={canvas} aria-hidden className={className} />;
};

export default PortalReveal;
