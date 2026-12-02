"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Matrix4, Mesh, Uniform, Vector3, type Camera } from "three";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import { TV_SCREEN } from "./tv";

// Drops color from everything except the TV's picture. A CSS grayscale can't make exceptions, so this stands
// in for one: same luma weights, applied to sRGB values. The gray has to be taken from the color as it looks
// after the view's brightness/contrast filter (that order keeps warm tones bright), so it's computed there and
// worked back to the value the filter will turn into it. Must be the last effect. A pixel is the TV's when the point the depth buffer
// puts there lies inside the screen's box, so anything in front of the screen still goes gray.
const fragmentShader = `
uniform mat4 clipToScreen;
uniform vec3 screenCenter;
uniform vec3 screenHalf;
uniform bool hasScreen;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The view's CSS filter (SKY in Navbar.tsx): brightness(0.7) contrast(2) is c * 1.4 - 0.5. Change them together.
const float GAIN = 1.4;
const float LIFT = 0.5;

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  outputColor = inputColor;
  if (hasScreen) {
    vec4 p = clipToScreen * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    if (all(lessThan(abs(p.xyz / p.w - screenCenter), screenHalf))) return;
  }
  vec3 srgb = sRGBTransferOETF(vec4(clamp(inputColor.rgb, 0.0, 1.0), 1.0)).rgb;
  float plain = dot(srgb, LUMA);
  // See-through pixels (haze, soft edges) get the sky added behind them before the filter, so only solid ones
  // can be worked backwards.
  float filtered = dot(clamp(srgb * GAIN - LIFT, 0.0, 1.0), LUMA);
  float gray = mix(plain, (filtered + LIFT) / GAIN, smoothstep(0.9, 1.0, inputColor.a));
  outputColor.rgb = sRGBTransferEOTF(vec4(vec3(gray), 1.0)).rgb;
}
`;

const DEPTH_SLACK = 0.015;

class NoirImpl extends Effect {
  constructor() {
    super("NoirEffect", fragmentShader, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ["clipToScreen", new Uniform(new Matrix4())],
        ["screenCenter", new Uniform(new Vector3())],
        ["screenHalf", new Uniform(new Vector3())],
        ["hasScreen", new Uniform(false)],
      ]),
    });
  }

  step(camera: Camera, screen: Mesh | undefined) {
    // Mid-pop the screen is scaled to nothing and has no inverse.
    const shown = screen !== undefined && screen.visible && screen.scale.x > 1e-3;
    this.uniforms.get("hasScreen")!.value = shown;
    if (!shown) return;
    camera.updateMatrixWorld();
    screen.updateWorldMatrix(true, false);
    (this.uniforms.get("clipToScreen")!.value as Matrix4)
      .copy(screen.matrixWorld)
      .invert()
      .multiply(camera.matrixWorld)
      .multiply(camera.projectionMatrixInverse);
    if (!screen.geometry.boundingBox) screen.geometry.computeBoundingBox();
    const box = screen.geometry.boundingBox!;
    box.getCenter(this.uniforms.get("screenCenter")!.value as Vector3);
    box
      .getSize(this.uniforms.get("screenHalf")!.value as Vector3)
      .multiplyScalar(0.5)
      .addScalar(DEPTH_SLACK);
  }
}

const Noir = () => {
  const scene = useThree((state) => state.scene);
  const effect = useMemo(() => new NoirImpl(), []);
  const screen = useRef<Mesh | undefined>(undefined);

  useEffect(() => () => effect.dispose(), [effect]);

  useFrame(({ camera }) => {
    if (!screen.current) {
      const found = scene.getObjectByName(TV_SCREEN);
      if (found instanceof Mesh) screen.current = found;
    }
    effect.step(camera, screen.current);
  });

  return <primitive object={effect} />;
};

export default Noir;
