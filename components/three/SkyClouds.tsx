"use client";

import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

/**
 * Realistic-looking procedural clouds behind the model. A fragment shader builds the cloud field
 * from domain-warped fractal noise and lights it by marching a few steps towards the sun, so
 * thick cores fall into shade while thin edges glow. It is rendered at reduced resolution into an
 * offscreen target (clouds are soft, so nobody can tell) and drawn behind everything at the far
 * plane, letting the DOM sky show through the gaps.
 */

/** Resolution of the cloud pass relative to the canvas (0.5 = a quarter of the pixels). */
const RESOLUTION = 0.5;
/** Screen heights the clouds travel over the whole scroll — less than the tower, so they read as far away. */
const TRAVEL = 1;
/** Cloud size: higher = smaller, more numerous clouds. */
const SCALE = 2.6;
/** Share of sky left clear (roughly 0.45 = overcast, 0.6 = a few scattered clouds). */
const COVERAGE = 0.53;
/** Horizontal drift, in noise units per second. */
const WIND = 0.012;
/**
 * Sunlit and shaded cloud colours for the red-to-orange evening sky behind: soft peach where the
 * sun catches them, shading into deep red up high and orange towards the horizon, with some cloud
 * banks catching golden-yellow light instead.
 */
const LIT_TOP = "#f9c6a2";
const SHADE_TOP = "#a6271a";
const LIT_HORIZON = "#fcd6b2";
const SHADE_HORIZON = "#d85a2a";
const LIT_YELLOW = "#ffd75e";
/** How strongly the yellow banks take over (0 = none, 1 = fully yellow). */
const YELLOW_AMOUNT = 0.95;
/** Cloud opacity at its thickest (1 = solid). */
const CLOUD_OPACITY = 0.88;

/**
 * Raw sRGB channels as a GLSL vec3. Neither pass converts colour space, so what the shader writes
 * is exactly what appears on screen — matching the CSS colours of the sky behind.
 */
const srgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(4));
  return `vec3(${r}, ${g}, ${b})`;
};

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const CLOUD_FRAG = /* glsl */ `
  precision highp float;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uScroll;
  varying vec2 vUv;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  // Rotate between octaves so the grid never lines up.
  const mat2 OCT = mat2(1.6, 1.2, -1.2, 1.6);
  float fbm(vec2 p, int octaves) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 6; i++) {
      if (i >= octaves) break;
      sum += amp * noise(p);
      p = OCT * p;
      amp *= 0.5;
    }
    return sum;
  }

  float density(vec2 p, int octaves) {
    // Stretched sideways, so clouds lie in flattened, receding banks.
    vec2 q = p * vec2(1.0, 2.0) * ${SCALE.toFixed(2)};
    q.x += uTime * ${WIND.toFixed(4)};
    // Warp the field so the billows curl instead of looking like plain noise.
    q += (vec2(noise(q * 0.6 + 1.7), noise(q * 0.6 + 9.2)) - 0.5) * 1.3;
    // Fine detail creeps slowly on its own, so edges boil a little as the clouds drift.
    float f = fbm(q + vec2(0.0, uTime * 0.004), octaves);
    return smoothstep(${COVERAGE.toFixed(3)}, ${(COVERAGE + 0.22).toFixed(3)}, f);
  }

  void main() {
    float aspect = uResolution.x / uResolution.y;
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
    // Scrolling down moves the clouds up the screen.
    p.y -= uScroll * ${TRAVEL.toFixed(2)};

    float d = density(p, 6);
    if (d <= 0.001) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // March towards the sun to see how much cloud the light crosses. It's evening: the sun is low
    // on the left, below the clouds, so it lights their undersides.
    vec2 sun = normalize(vec2(-0.85, -0.35));
    float depth = 0.0;
    for (int i = 1; i <= 4; i++) depth += density(p + sun * 0.03 * float(i), 4);
    float light = exp(-depth * 0.75);

    // Screen height picks the palette, like the sky gradient behind (which doesn't scroll either).
    float horizon = smoothstep(0.85, 0.0, vUv.y);
    vec3 lit = mix(${srgb(LIT_TOP)}, ${srgb(LIT_HORIZON)}, horizon);
    // Some banks catch golden-yellow light: large, slow patches drifting with the clouds.
    float yellow = smoothstep(0.42, 0.68, noise(p * vec2(0.9, 1.6) + vec2(uTime * ${WIND.toFixed(4)} * 0.4, 11.0)));
    lit = mix(lit, ${srgb(LIT_YELLOW)}, yellow * ${YELLOW_AMOUNT.toFixed(2)});
    vec3 shade = mix(${srgb(SHADE_TOP)}, ${srgb(SHADE_HORIZON)}, horizon);
    vec3 col = mix(shade, lit, light);
    // Thin edges let light through and glow (the silver lining).
    col = mix(col, lit, (1.0 - d) * 0.45);

    // Premultiplied alpha; slightly see-through even at the core, like real cloud.
    float a = d * ${CLOUD_OPACITY.toFixed(2)};
    gl_FragColor = vec4(col * a, a);
  }
`;

const DISPLAY_FRAG = /* glsl */ `
  uniform sampler2D uClouds;
  varying vec2 vUv;
  void main() {
    gl_FragColor = texture2D(uClouds, vUv);
  }
`;
/** Fullscreen quad at the far plane: behind the model, depth-tested so the model covers it. */
const DISPLAY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.99999, 1.0);
  }
`;

const noRaycast = () => null;
const _clearColor = new THREE.Color();

/** The offscreen cloud pass plus the quad that shows its result in the main scene. */
const createClouds = () => {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: CLOUD_FRAG,
    uniforms: {
      uResolution: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uScroll: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene().add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const display = new THREE.Mesh(
    quad.geometry,
    new THREE.ShaderMaterial({
      vertexShader: DISPLAY_VERT,
      fragmentShader: DISPLAY_FRAG,
      uniforms: { uClouds: { value: target.texture } },
      transparent: true,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false,
    }),
  );
  display.frustumCulled = false;
  display.renderOrder = -1;
  display.raycast = noRaycast;

  const dispose = () => {
    target.dispose();
    material.dispose();
    quad.geometry.dispose();
    display.material.dispose();
  };
  return { target, material, scene, camera, display, dispose };
};

type SkyCloudsProps = {
  /** Smoothed scroll progress (0–1), written earlier in the same frame by the camera. */
  scroll: RefObject<number>;
};

const SkyClouds = ({ scroll }: SkyCloudsProps) => {
  const holder = useRef<THREE.Group>(null);
  const clouds = useRef<ReturnType<typeof createClouds>>(null);

  useEffect(() => {
    const c = createClouds();
    clouds.current = c;
    holder.current?.add(c.display);
    return () => {
      c.display.removeFromParent();
      c.dispose();
      clouds.current = null;
    };
  }, []);

  // Default priority (0): runs after the camera's useFrame (priority -1) has updated the scroll.
  useFrame(({ gl, size, viewport, clock }) => {
    const c = clouds.current;
    if (!c) return;
    const w = Math.max(1, Math.round(size.width * viewport.dpr * RESOLUTION));
    const h = Math.max(1, Math.round(size.height * viewport.dpr * RESOLUTION));
    if (c.target.width !== w || c.target.height !== h) c.target.setSize(w, h);

    const u = c.material.uniforms;
    u.uResolution.value.set(w, h);
    u.uTime.value = clock.elapsedTime;
    u.uScroll.value = scroll.current ?? 0;

    const previous = gl.getRenderTarget();
    gl.getClearColor(_clearColor);
    const clearAlpha = gl.getClearAlpha();
    gl.setRenderTarget(c.target);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(c.scene, c.camera);
    gl.setRenderTarget(previous);
    gl.setClearColor(_clearColor, clearAlpha);
  });

  return <group ref={holder} />;
};

export default SkyClouds;
