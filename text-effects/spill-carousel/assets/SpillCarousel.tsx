"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

export type SpillImage = string | { src: string; alt?: string };

export interface SpillCarouselProps {
  images: SpillImage[];
  /** Card width in px (the frame adds a bezel around it). Shrinks to fit the parent. */
  width?: number;
  /** width / height of the picture. */
  aspect?: number;
  /** Seconds per transition. */
  duration?: number;
  /** How much the image content bends the spill's edge (0 = plain organic circle). */
  spread?: number;
  /** Extra wobble on the edge, independent of the images. */
  wobble?: number;
  startIndex?: number;
  loop?: boolean;
  /** Thick light frame around the card. */
  bezel?: boolean;
  onChange?: (index: number) => void;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
}

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// mask = 1 where the new image shows. The field is distance from the click,
// pushed outward where the old image is bright / the new one is dark (so the
// spill flows around objects), plus a little value noise.
const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uFrom, uTo, uFromL, uToL;
uniform vec2 uOrigin;
uniform float uAspect, uMaxD, uT, uSpread, uWobble, uEdge, uSeed, uFade, uP;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec4 a = texture2D(uFrom, vUv);
  vec4 b = texture2D(uTo, vUv);
  float mask;
  if (uFade > 0.5) {
    mask = uP;
  } else {
    vec2 q = (vUv - uOrigin) * vec2(uAspect, 1.0);
    float d = length(q) / uMaxD;
    float c = 0.65 * texture2D(uFromL, vUv).r + 0.35 * (1.0 - texture2D(uToL, vUv).r) - 0.5;
    vec2 np = vUv * vec2(uAspect, 1.0);
    float n = 0.55 * vnoise(np * 4.0 + uP * 0.6)
            + 0.30 * vnoise(np * 11.0 - uP * 0.9)
            + 0.15 * vnoise(np * 28.0 + uP * 1.7) - 0.5;
    float f = d + smoothstep(0.0, 0.18, d) * (uSpread * c + uWobble * n);
    mask = 1.0 - smoothstep(uT - uEdge, uT, f);
    // Ink-like front: a thin dark rim just inside the spill, and a faint
    // shadow cast ahead of it onto the old image.
    float rim = mask * smoothstep(uT - uEdge * 7.0, uT - uEdge, f);
    float shade = (1.0 - mask) * (1.0 - smoothstep(uT, uT + uEdge * 14.0, f));
    b.rgb *= 1.0 - 0.22 * rim;
    a.rgb *= 1.0 - 0.16 * shade;
  }
  gl_FragColor = mix(a, b, mask);
}`;

interface Slot {
  img: HTMLImageElement | null;
  tex: WebGLTexture | null;
  luma: WebGLTexture | null;
  key: string; // size the textures were built for
}

const norm = (im: SpillImage) => (typeof im === "string" ? { src: im, alt: "" } : { src: im.src, alt: im.alt ?? "" });

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

// A tiny, blurred, contrast-stretched brightness map. Bilinear sampling of
// this in the shader is what makes the spill's edge smooth and blobby.
function lumaCanvas(img: HTMLImageElement, aspect: number) {
  const mid = document.createElement("canvas");
  mid.width = 192;
  mid.height = Math.round(192 / aspect);
  drawCover(mid.getContext("2d")!, img, mid.width, mid.height);
  const lw = 72;
  const lh = Math.max(2, Math.round(lw / aspect));
  const out = document.createElement("canvas");
  out.width = lw;
  out.height = lh;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(mid, 0, 0, lw, lh);
  const data = ctx.getImageData(0, 0, lw, lh);
  let l = new Float32Array(lw * lh);
  for (let i = 0; i < l.length; i++) {
    const p = i * 4;
    l[i] = (0.299 * data.data[p] + 0.587 * data.data[p + 1] + 0.114 * data.data[p + 2]) / 255;
  }
  for (let pass = 0; pass < 1; pass++) {
    const nl = new Float32Array(l.length);
    for (let y = 0; y < lh; y++)
      for (let x = 0; x < lw; x++) {
        let s = 0;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= lw || yy >= lh) continue;
            s += l[yy * lw + xx];
            c++;
          }
        nl[y * lw + x] = s / c;
      }
    l = nl;
  }
  let lo = 1;
  let hi = 0;
  for (const v of l) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const range = Math.max(hi - lo, 0.05);
  for (let i = 0; i < l.length; i++) {
    const v = Math.round(((l[i] - lo) / range) * 255);
    data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = v;
    data.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return out;
}

// Ease-in-out so the whole duration reads as motion. Any ease-out front-loads
// it: the area grows as r², so the card is mostly covered in the first third.
// Pure sine sits still for the first ~200 ms, so blend in some linear
// motion to keep the click feeling responsive.
const ease = (t: number) => 0.35 * t + 0.65 * (0.5 - 0.5 * Math.cos(Math.PI * t));
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function SpillCarousel({
  images,
  width = 320,
  aspect = 3 / 4,
  duration = 1,
  spread = 0.42,
  wobble = 0.14,
  startIndex = 0,
  loop = true,
  bezel = true,
  onChange,
  className,
  style,
  "aria-label": ariaLabel = "Image carousel",
}: SpillCarouselProps) {
  const items = images.map(norm);
  const count = items.length;
  const [index, setIndex] = useState(() => Math.min(Math.max(startIndex, 0), Math.max(count - 1, 0)));
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const glRef = useRef<{
    gl: WebGLRenderingContext;
    u: Record<string, WebGLUniformLocation | null>;
    blank: WebGLTexture;
  } | null>(null);
  const slots = useRef<Slot[]>([]);
  const anim = useRef({ from: index, to: index, start: 0, origin: [0.5, 0.5], raf: 0, seed: 0 });
  const opts = useRef({ duration, spread, wobble, aspect });
  opts.current = { duration, spread, wobble, aspect };
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const srcKey = items.map((i) => i.src).join("\n");

  const ensureTextures = useCallback((i: number) => {
    const g = glRef.current;
    const slot = slots.current[i];
    const canvas = canvasRef.current;
    if (!g || !slot?.img || !canvas) return false;
    const key = `${canvas.width}x${canvas.height}`;
    if (slot.key === key && slot.tex) return true;
    const { gl } = g;
    const cover = document.createElement("canvas");
    cover.width = canvas.width;
    cover.height = canvas.height;
    drawCover(cover.getContext("2d")!, slot.img, cover.width, cover.height);
    const upload = (src: HTMLCanvasElement, tex: WebGLTexture | null) => {
      const t = tex ?? gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    slot.tex = upload(cover, slot.tex);
    slot.luma = upload(lumaCanvas(slot.img, canvas.width / canvas.height), slot.luma);
    slot.key = key;
    return true;
  }, []);

  const draw = useCallback(
    (p: number) => {
      const g = glRef.current;
      const canvas = canvasRef.current;
      if (!g || !canvas) return;
      const { gl, u, blank } = g;
      const a = anim.current;
      const okFrom = ensureTextures(a.from);
      const okTo = ensureTextures(a.to);
      const sFrom = slots.current[a.from];
      const sTo = slots.current[a.to];
      const bind = (unit: number, tex: WebGLTexture | null | undefined, name: string) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex ?? blank);
        gl.uniform1i(u[name], unit);
      };
      bind(0, okFrom ? sFrom.tex : null, "uFrom");
      bind(1, okTo ? sTo.tex : null, "uTo");
      bind(2, okFrom ? sFrom.luma : null, "uFromL");
      bind(3, okTo ? sTo.luma : null, "uToL");

      const asp = canvas.width / canvas.height;
      const [ox, oy] = a.origin;
      let maxD = 0;
      for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]])
        maxD = Math.max(maxD, Math.hypot((cx - ox) * asp, cy - oy));
      const { spread: s, wobble: w } = opts.current;
      // Lowest/highest value the field can take, so p=0 shows nothing and
      // p=1 shows everything with no dead time at either end.
      let lo = 0;
      for (let d = 0; d <= 1; d += 0.01) lo = Math.min(lo, d - smooth(0, 0.18, d) * (s + w) / 2);
      const hi = 1 + (s + w) / 2;
      const edge = 1.5 / (maxD * canvas.height);
      const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      gl.uniform2f(u.uOrigin, ox, oy);
      gl.uniform1f(u.uAspect, asp);
      gl.uniform1f(u.uMaxD, maxD);
      gl.uniform1f(u.uSpread, s);
      gl.uniform1f(u.uWobble, w);
      gl.uniform1f(u.uEdge, edge);
      gl.uniform1f(u.uSeed, a.seed);
      gl.uniform1f(u.uP, p);
      gl.uniform1f(u.uFade, reduce ? 1 : 0);
      gl.uniform1f(u.uT, lo - edge + (hi + 0.01 - (lo - edge)) * ease(p));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    [ensureTextures],
  );

  // GL setup + image loading.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const gl = canvas.getContext("webgl", { premultipliedAlpha: false, antialias: false });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const n of ["uFrom", "uTo", "uFromL", "uToL", "uOrigin", "uAspect", "uMaxD", "uT", "uSpread", "uWobble", "uEdge", "uSeed", "uFade", "uP"])
      u[n] = gl.getUniformLocation(prog, n);
    const blank = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([214, 214, 210, 255]));
    glRef.current = { gl, u, blank };

    let alive = true;
    slots.current = srcKey.split("\n").map((src) => {
      const slot: Slot = { img: null, tex: null, luma: null, key: "" };
      if (!src) return slot;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        if (!alive) return;
        slot.img = img;
        const a = anim.current;
        if (!a.raf) draw(1);
      };
      img.src = src;
      return slot;
    });

    const ro = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (!anim.current.raf) draw(1);
    });
    ro.observe(canvas);

    return () => {
      alive = false;
      ro.disconnect();
      cancelAnimationFrame(anim.current.raf);
      anim.current.raf = 0;
      for (const s of slots.current) {
        if (s.tex) gl.deleteTexture(s.tex);
        if (s.luma) gl.deleteTexture(s.luma);
      }
      gl.deleteTexture(blank);
      gl.deleteProgram(prog);
      gl.deleteBuffer(buf);
      glRef.current = null;
    };
  }, [srcKey, draw]);

  const go = useCallback(
    (dir: 1 | -1, fromButton?: HTMLElement | null) => {
      if (count < 2) return;
      const a = anim.current;
      const current = a.to; // finish any running spill instantly
      let next = current + dir;
      if (loop) next = (next + count) % count;
      else if (next < 0 || next >= count) return;
      cancelAnimationFrame(a.raf);
      const canvas = canvasRef.current;
      let origin: [number, number] = [dir < 0 ? 0.1 : 0.9, 0.5];
      if (canvas && fromButton) {
        const r = canvas.getBoundingClientRect();
        const b = fromButton.getBoundingClientRect();
        origin = [(b.left + b.width / 2 - r.left) / r.width, (b.top + b.height / 2 - r.top) / r.height];
      }
      a.from = current;
      a.to = next;
      a.origin = origin;
      a.seed = (a.seed + 17.31) % 100;
      a.start = performance.now();
      setIndex(next);
      setBusy(true);
      onChangeRef.current?.(next);
      const tick = () => {
        const now = performance.now();
        const p = Math.min(1, (now - a.start) / (opts.current.duration * 1000));
        draw(p);
        if (p < 1) a.raf = requestAnimationFrame(tick);
        else {
          a.raf = 0;
          a.from = a.to;
          setBusy(false);
        }
      };
      a.raf = requestAnimationFrame(tick);
    },
    [count, loop, draw],
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1, prevRef.current);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1, nextRef.current);
    }
  };

  const atStart = !loop && index === 0;
  const atEnd = !loop && index === count - 1;
  const current = items[index];

  return (
    <div
      className={className}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      onKeyDown={onKey}
      style={{
        width: "100%",
        maxWidth: width + (bezel ? 14 : 0),
        boxSizing: "border-box",
        padding: bezel ? 7 : 0,
        borderRadius: bezel ? 26 : 0,
        background: bezel ? "linear-gradient(180deg, #fdfdfd 0%, #f3f4f5 100%)" : undefined,
        boxShadow: bezel
          ? [
              "inset 0 1px 0 rgba(255,255,255,1)", // top highlight
              "inset 0 -1px 0 rgba(15,20,30,.06)", // bottom shade
              "0 0 0 1px rgba(15,20,30,.06)", // hairline
              "0 1px 2px rgba(15,20,30,.06)",
              "0 6px 14px -4px rgba(15,20,30,.10)",
              "0 24px 44px -20px rgba(15,20,30,.28)",
            ].join(", ")
          : undefined,
        ...style,
      }}
    >
      <div style={{ position: "relative", aspectRatio: String(aspect), borderRadius: bezel ? 19 : 12, overflow: "hidden", background: "#d6d6d2" }}>
        <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
        {/* Recessed look: the picture sits slightly below the bezel. */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "inherit",
            pointerEvents: "none",
            boxShadow:
              "inset 0 0 0 1px rgba(10,15,25,.10), inset 0 2px 5px rgba(10,15,25,.22), inset 0 -1px 0 rgba(255,255,255,.12)",
          }}
        />
        <span
          aria-live="polite"
          style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}
        >
          {count ? `Image ${index + 1} of ${count}${current?.alt ? `: ${current.alt}` : ""}` : ""}
        </span>
        {count > 1 && (
          <>
            <ArrowButton ref={prevRef} side="left" busy={busy} disabled={atStart} onClick={(e) => go(-1, e.currentTarget)} />
            <ArrowButton ref={nextRef} side="right" busy={busy} disabled={atEnd} onClick={(e) => go(1, e.currentTarget)} />
          </>
        )}
      </div>
    </div>
  );
}

function ArrowButton({
  ref,
  side,
  busy,
  disabled,
  onClick,
}: {
  ref: React.Ref<HTMLButtonElement>;
  side: "left" | "right";
  busy: boolean;
  disabled: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      ref={ref}
      type="button"
      aria-label={side === "left" ? "Previous image" : "Next image"}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      style={{
        position: "absolute",
        top: "50%",
        [side]: "6%",
        width: "9.5%",
        aspectRatio: "1",
        minWidth: 26,
        padding: 0,
        border: "none",
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        cursor: disabled ? "default" : "pointer",
        color: "#1d1f22",
        background: busy ? "rgba(238,239,240,.85)" : "rgba(255,255,255,.97)",
        boxShadow: pressed
          ? "inset 0 1px 3px rgba(10,15,25,.22), 0 1px 2px rgba(10,15,25,.12)"
          : "inset 0 -1px 0 rgba(10,15,25,.08), inset 0 1px 0 #fff, 0 0 0 .5px rgba(10,15,25,.08), 0 2px 4px rgba(10,15,25,.10), 0 6px 14px -4px rgba(10,15,25,.22)",
        opacity: disabled ? 0.35 : 1,
        transform: `translateY(-50%) scale(${pressed ? 0.9 : 1})`,
        transition: "transform .12s ease, box-shadow .12s ease, background .2s ease, opacity .2s ease",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <svg viewBox="0 0 24 24" width="46%" height="46%" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={side === "left" ? "M14.5 6 8.5 12l6 6" : "M9.5 6l6 6-6 6"} />
      </svg>
    </button>
  );
}
