"use client";

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { Uniform } from "three";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";

// Grain is a black/white speckle layer composited over each pixel with "normal" blending, alpha included, so it
// also lands on the transparent background where the sky (a separate layer behind the canvas) shows through.
// The colors are premultiplied, matching the rest of the composer chain.
const fragmentShader = `
uniform float intensity;
uniform float grainSize;

// "Hash without sine" (Dave Hoskins): two independent values per integer cell, with no visible lattice.
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 cell = floor(uv / texelSize / grainSize);
  // Sum of two hashes leans toward the middle, so most cells are faint and a few pop, like film.
  vec2 h = hash22(cell);
  float n = h.x + h.y - 1.0;
  float k = abs(n) * intensity;
  vec3 speck = vec3(step(0.0, n));
  outputColor = vec4(inputColor.rgb * (1.0 - k) + speck * k, inputColor.a * (1.0 - k) + k);
}
`;

type FilmGrainOptions = {
  /** Strength of the strongest specks, 0-1. */
  intensity?: number;
  /** Grain cell size in CSS pixels. */
  size?: number;
};

// Static: the pattern is fixed to screen pixels and never changes.
class FilmGrainImpl extends Effect {
  constructor({ intensity = 0.09, size = 1.25 }: FilmGrainOptions = {}) {
    super("FilmGrainEffect", fragmentShader, {
      blendFunction: BlendFunction.SRC,
      // Depth isn't used: the pass runs depth-reading effects first, and the grain must come before Noir.
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ["intensity", new Uniform(intensity)],
        ["grainSize", new Uniform(size)],
      ]),
    });
  }

  setPixelRatio(dpr: number, size: number) {
    // Whole device pixels only: a fractional cell (e.g. 1.25px) alternates 1px and 2px cells, which reads as a grid.
    this.uniforms.get("grainSize")!.value = Math.max(1, Math.round(size * dpr));
  }
}

const FilmGrain = ({ intensity = 0.09, size = 1.25 }: FilmGrainOptions) => {
  const dpr = useThree((state) => state.viewport.dpr);
  const effect = useMemo(() => new FilmGrainImpl({ intensity, size }), [intensity, size]);

  useEffect(() => effect.setPixelRatio(dpr, size), [effect, dpr, size]);
  useEffect(() => () => effect.dispose(), [effect]);

  return <primitive object={effect} />;
};

export default FilmGrain;
