---
name: skeuomorphic-joystick-switch
description: Build the joystick switch, a skeuomorphic two-position lever with a glossy red ball on a steel stick, set in a floating white and frosted-plastic case with a green circuit board and a warm lamp glowing inside. Use when the user asks for this component, a variation of it, or a realistic joystick, arcade stick, lever, toggle switch, frosted or translucent case, or lamp behind plastic.
---

# Joystick switch

A small white box hovering at an angle, its lid half opaque and half frosted. A red ball on a short steel stick snaps between left (off) and up (on). A moment after it lands, a lamp inside the case comes on and floods the plastic with orange and pink.

For general lighting and material rules, see the `skeuomorphic-design` skill.

## Full code

- [references/index.js](references/index.js): lever poses, motion, dragging, lamp timing. Exports `mount(root)`, which returns a cleanup function.
- [references/artwork.js](references/artwork.js): the three SVG layers.
- [references/style.css](references/style.css): shadow, lamp fade, pose-dependent shading, focus ring.
- [references/sound.js](references/sound.js): touch, microswitch, landing and relay sounds. It imports the sound kit, `sfx.js`, which is in the `skeuomorphic-design` skill's `references/`; copy that too and correct the import path.

Needs a bundler that accepts CSS imports, and Tailwind v4 for a few layout classes. SVG IDs are shared, so it supports one instance per page.

## Anatomy

`viewBox="0 -145 1250 1350"`, traced at four units per pixel of the reference video. Three stacked SVGs, back to front:

| Layer | Contents |
|---|---|
| `case` | white base with a pale band on its front corner; frosted lid; opaque plate over the lid's left half; white ridge and dark notch where the halves join |
| `lamp` | halo, core, red wash along the lid's lower right edge, pink in the clear corner, orange patch beside the joint |
| `lever` | dome (one drawing per pose), collar, disc with a thin seam, stick, ball |

Under them is a blurred ellipse as the shadow; over them, one transparent button.

## Light

From above and slightly right. The left lower side of the base is `#bababa`, the right `#bbbabb` falling to `#b1b0b1`, and the front corner between them `#d2d2d2`. The ball reflects a bright room above and a dark floor below, with the horizon just above its middle.

## Colours

| Part | Values |
|---|---|
| Opaque plate | `#dcdcdc` to `#f7f7f7`, brightest near the top corner |
| Behind the frosting | board `#79ab85`, dark chip `#3b3c38`, neutral `#727f74`, bright green pad `#76bd87` |
| Ball | `#d92a3b`, floor `#9c1022`, window `#fa9aa0`, rim `#f79aa0` |
| Lamp | core `#fff4e4`, `#ffcf8c`, halo `#ff8a5e` to `#ee8a94`, edge wash `#e67f88` |
| Dome, lever left | `#f3f2f2` to `#a69ea0`, fading out at the bottom |
| Outline (`--edge`) | `#b4b4b4`, needed because the lid is as light as the page |

## Key techniques

**Frosted plastic is blurred contents under sharp edges.** Flat colour blobs with `stdDeviation` 18 to 30 are clipped to a crisp lid outline. Bright shoulder lines, blur 5 to 10, sit on top. No detail inside is ever sharp.

**One number drives the lever.** `t` runs from -1 (left) to 1 (up). Each measurement has three values, off, halfway and on, blended by `level + (on - off)/2 * t + ((on + off)/2 - level) * t²`. The ball goes (250,383), (437,112), (666,14), so it swings on an arc. The stick is drawn from its foot to wherever the ball is.

**Highlights stay upright.** The ball is moved and scaled, never rotated. Only the stick turns.

**Pose-dependent shading crossfades** through the CSS variable `--up`: the dome, the side-lit or front-lit steel, the gap behind the disc and the glint under the ball.

**Motion blur** is two copies of the ball, placed .45 of a frame's travel either side, with opacity following speed up to .4.

## States and motion

Measured from the video, except where noted.

| State | What changes | Timing |
|---|---|---|
| Throw | lever crosses, no overshoot | 118ms, smoothstep |
| Lamp | switches 200ms after the throw starts | on in 30ms, off in 70ms |
| Case, on a throw | shoved down when thrown up, up when thrown left | spring, stiffness 70, damping 7, first speed 950 units/s; peaks near 5% of the height at about 150ms |
| Case, idle | slow hover | two sines, 13 and 5 units (design choice; the video's drift is irregular) |
| Dragging | lever follows the pointer, then snaps to the nearer side | direct |
| Reduced motion | no hover, shove or travel | instant |

## Sound

Computed, not sampled: a steel stick in a gate, inside a thin hollow case with a microswitch and a lamp relay. Each throw is one buffer timed from the motion curve.

| Moment | Sound | Peak |
|---|---|---|
| Pointer down | fingertip and nail on the glossy ball | -28 dB |
| Throw crosses 0, 59ms | microswitch tick, 3.1 to 9.6kHz, .1ms contact | -20 dB |
| 96% of travel, about 104ms | stick meets the gate: steel 1.9 to 9.1kHz over case 285Hz to 1.2kHz, .26ms contact, two bounces | -9 dB |
| 34 to 60ms after landing | circuit board shifts in its slots, three faint ticks | -33 dB |
| 200ms, with the lamp | relay: arm, then contacts 2ms later, muffled by the case; gentler when switching off | -22 on, -25 off |
| Dragging | microswitch at the middle; the gate sounds as hard as it was pushed | varies |

The relay gives the lamp's delay a cause. Off is 6% lower than on, and sounds sit slightly left when the ball is on the left. Letting go near the gate lands softly, a new throw cuts off the last, and with reduced motion everything plays within 60ms.

## Behaviour and accessibility

One `<button role="switch">` clipped to the object's outline. Click, Space or Enter flips it. Up and Right turn it on, Left and Down turn it off. The ball can be dragged; a drag suppresses the click that follows it.

## Customising

- **Size:** `--size`, default 256px wide and about 276px tall.
- **Ball colour:** change the `ball`, `floor` and `window` gradients together, keeping light, body and floor in that order.
- **Lamp colour:** keep the core almost white and recolour the halo and washes.
- **Feel:** `THROW_MS`, `LAMP_LAG`, `KICK`. The sounds follow the first two.

## Pitfalls

- Do not name an SVG class `outline`: Tailwind generates a utility for it and draws boxes around the paths.
- A blur filter's region must extend well past the shape, or the glow ends in a straight line. The ball is drawn around (0,0), so the region starts at -400.
- Lighting the lamp with the lever makes them feel like one picture. The 200ms lag is what suggests a mechanism.
- Keep the case, lamp and lever in separate SVGs, so the many blurs in the case are not repainted on every frame.
- The reference has no ground shadow. A faint one is added so the case reads as floating on a plain page.
