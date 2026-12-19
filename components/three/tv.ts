import * as THREE from "three";

// The TV hung on the monolith's Games face. Blender duplicates come through as "Wires001", "Lights001", ...
export type TvKind = "frame" | "screen" | "lights" | "wires" | "connector";

export const TV_SCREEN = "Screen-tv";

const PREFIXES: [prefix: string, kind: TvKind][] = [
  ["Frame-tv", "frame"],
  // The knob on the frame's side, exported under Blender's default name.
  ["Cylinder", "frame"],
  [TV_SCREEN, "screen"],
  ["Lights", "lights"],
  ["Connector", "connector"],
  ["Wires", "wires"],
];

export const tvKind = (name: string): TvKind | null =>
  PREFIXES.find(([prefix]) => name.startsWith(prefix))?.[1] ?? null;

export const isTvPart = (name: string) => tvKind(name) !== null;

/** The order the parts build in: the set itself, then its lights, then the cabling. */
export const tvRank = (name: string) => PREFIXES.findIndex(([prefix]) => name.startsWith(prefix));

// The monolith spotlight's color, so the two lights mix into one.
export const TV_LIGHT_COLOR = "#fff6e8";

// Dead-channel static: coarse noise pixels tinted by drifting rainbow bands, with scanlines, rows that tear
// sideways and a bright bar rolling down. Only the front (local -X) shows it; the sides stay black. A video can be
// tuned in over it: `clipMix` fades from the static (0) to the clip (1), which keeps the scanlines and vignette.
const STATIC_VERTEX = `
varying vec3 vLocal;
varying vec3 vFacing;

void main() {
  vLocal = position;
  vFacing = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const STATIC_FRAGMENT = `
uniform float time;
uniform float power;
uniform sampler2D clip;
uniform float clipMix;
// Crops the clip to fill the square screen (cover).
uniform vec2 clipScale;
varying vec3 vLocal;
varying vec3 vFacing;

const float HALF = 0.7;
const float CELLS = 72.0;
const float FPS = 16.0;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

vec3 hue(float h) {
  return clamp(abs(fract(h + vec3(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
}

void main() {
  vec3 color = vec3(0.002);
  if (vFacing.x < -0.5) {
    vec2 uv = vec2(vLocal.z, vLocal.y) / (2.0 * HALF) + 0.5;
    float frame = mod(floor(time * FPS), 997.0);
    vec2 cell = floor(uv * CELLS);

    // Some blocks of rows jump sideways on each frame.
    float block = floor(cell.y / 4.0);
    float tear = step(0.86, hash(vec3(block, frame, 3.0))) * (hash(vec3(block, frame, 5.0)) - 0.5);
    cell.x = floor(cell.x + tear * CELLS * 0.4);

    float n = hash(vec3(cell, frame));
    float jitter = hash(vec3(cell.yx, frame + 11.0)) - 0.5;
    float bands = (cell.x * 0.35 + cell.y) / CELLS * 1.4 + sin(cell.y / CELLS * 6.0 + time * 0.9) * 0.12;
    vec3 rainbow = hue(bands - time * 0.18 + jitter * 0.22);
    // A few specks stay white, like real static.
    rainbow = mix(rainbow, vec3(1.0), step(0.93, hash(vec3(cell, frame + 23.0))));

    float bar = smoothstep(0.16, 0.0, abs(fract(uv.y + time * 0.13) - 0.5));
    float scan = 0.82 + 0.18 * step(0.5, fract(uv.y * CELLS));
    vec2 v = uv * (1.0 - uv);
    float vignette = smoothstep(0.0, 0.05, v.x * v.y);
    color = rainbow * (0.12 + 0.88 * n * n) * (1.0 + bar * 0.5) * scan * vignette * power;
    if (clipMix > 0.0) {
      vec3 picture = texture2D(clip, (uv - 0.5) * clipScale + 0.5).rgb;
      picture *= (0.9 + 0.1 * scan) * vignette * power;
      color = mix(color, picture, clipMix);
    }
  }
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

const createStaticMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: STATIC_VERTEX,
    fragmentShader: STATIC_FRAGMENT,
    uniforms: {
      time: { value: 0 },
      power: { value: 0 },
      clip: { value: null },
      clipMix: { value: 0 },
      clipScale: { value: new THREE.Vector2(1, 1) },
    },
  });

/** `envMap` is what the metal parts reflect; without one metal renders nearly black. */
export const createTvMaterials = (envMap: THREE.Texture): Record<TvKind, THREE.Material> => ({
  frame: new THREE.MeshStandardMaterial({
    color: "#101012",
    flatShading: true,
    metalness: 0.5,
    roughness: 0.42,
    envMap,
    envMapIntensity: 0.6,
  }),
  screen: createStaticMaterial(),
  // White all through, so the beam and scene light shade the tubes on top of their own glow.
  lights: new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.6,
    emissive: TV_LIGHT_COLOR,
    emissiveIntensity: 0,
  }),
  wires: new THREE.MeshStandardMaterial({
    color: "#3a3a3f",
    metalness: 0.5,
    roughness: 0.45,
    envMap,
    envMapIntensity: 1.2,
  }),
  connector: new THREE.MeshStandardMaterial({
    color: "#3c3d42",
    flatShading: true,
    metalness: 0.5,
    roughness: 0.5,
    envMap,
    envMapIntensity: 0.6,
  }),
});
