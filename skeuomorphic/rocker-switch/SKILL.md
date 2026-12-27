---
name: skeuomorphic-rocker-switch
description: Build the rocker switch, a skeuomorphic on/off toggle in satin light grey with a dished thumb rest, a ridge that travels from side to side, a pinhole bluish-white LED and a damped snap. Use when the user asks for this component, a variation of it, or a realistic rocker, power switch or tactile toggle.
---

# Rocker switch

A satin plastic rocker in shades of the `#f2f2f2` page, set into a well carved in it. Its face is scooped into a thumb dish. Pressing one side sinks it and raises a ridge on the other, so the whole outline changes shape as it flips. That moving ridge is what makes it recognisable.

For general lighting and material rules, see the `skeuomorphic-design` skill.

## Full code

- [references/index.js](references/index.js): markup, shape and behaviour. Exports `mount(root)`, which returns a cleanup function.
- [references/style.css](references/style.css): all shading.
- [references/sound.js](references/sound.js): the touch and flip sounds. It imports the sound kit, `sfx.js`, which is in the `skeuomorphic-design` skill's `references/`; copy that too and correct the import path.

Needs a bundler that accepts CSS imports, and Tailwind v4 for a few layout classes. Without Tailwind, replace those classes with ordinary CSS. No other dependencies. IDs are global, so a page showing several switches needs a unique ID prefix for each.

## Anatomy

Drawn in one SVG, `viewBox="16 12 274 119"`, centred on x = 153, with overflow visible so shadows can extend past it. From back to front:

| Part | Shape | Finish |
|---|---|---|
| Recess | pill 274 x 116, radius 57 | `#b2b2b4`, `#cacacc`, `#dcdcdd`, `#ebebeb` from top to bottom, with a white lower lip |
| Cast shadow | wide ellipse, blur 9, towards the raised side | `#1c1d24` at 30% |
| Contact shadow | the cap's outline dropped 6 to 17 units, blur 4.5 | `#1c1d24` at 42% |
| Front wall | the cap's outline dropped 2 to 5.5 units | `#96979c` |
| Gap | 1.7 units visible around the lower cap | `#8f9095`, fading out upwards |
| Cap | 246 wide, flat bottom at y = 114, morphing top edge | convex shoulder |
| Dish | morphing closed outline, clipped to the cap | concave |
| Rim | 1 unit inside the cap's top edge | edge light |
| LED | radius 2.9 in a 3.5 hole | bluish white (`#ffffff` core, `#d2e4ff`, `#6fa9ff` edge), dark `#4b4f59` rim, very faint blue spill, radius 6.5 |

## Light

From above, centred. The shoulder is convex, so it is white at the top and shaded by mid-height (`#d0d0d2`). The dish is concave and does the opposite: `#c8c8ca` at the top, `#f8f8f9` at its lower lip. **These opposite gradients create the whole illusion of depth.** If you recolour the switch, keep them opposed.

## Key techniques

**One number drives everything.** `tilt` runs from 1 (on, right side pressed) to -1 (off, left side pressed). The off pose is the on pose mirrored about x = 153, and there is a separate level pose. Each point is blended through all three:

```js
const pose = (off, level, on, t) => level + (on - off) / 2 * t + ((on + off) / 2 - level) * t * t;
```

The level pose matters: a direct blend from on to off gives the wrong middle, because at centre the dish is wider (202 units against 169) and the top edge is nearly flat.

**The cap's top edge only moves vertically.** Its x positions are fixed, as they would be on a pivoting part. The dish outline moves in both directions.

**The dish edge is soft at the top and sharp at the bottom.** It is drawn twice, with blurs of 4.5 and 1.1, crossfaded by opposing vertical masks.

**Shadows move against the press.** The raised side throws a longer shadow and shows more front wall.

## States and motion

Measured from the reference over five flips. Both directions are the same, 420ms long, with no overshoot:

| Time (ms) | 0 | 50 | 83 | 133 | 167 | 216 | 266 | 300 | 340 | 367 | 420 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Progress | 0 | .035 | .09 | .20 | .27 | .40 | .51 | .64 | .89 | .965 | 1 |

It is a slow push to halfway, a snap past centre, then a soft landing. A standard ease-in-out loses the snap, and a spring adds a bounce that this heavy part does not have.

| State | What changes |
|---|---|
| Pointer down | leans 5% of its travel towards centre in 90ms |
| Released outside | returns in 90ms |
| Flip | the curve above; a new click starts from the current position |
| LED | follows position, not time: fully lit at tilt .28, dark at -.42 |
| Reduced motion | jumps straight to the new state |

The LED sits on the dish and travels with it: (239, 70.3) on, (215.2, 61) level, (174, 55.5) off. When dark it is a small dark hole with a pale glint.

## Sound

Computed, not sampled. The flip is rendered as one buffer from the motion curve, so its parts cannot drift from the picture.

| Moment | Sound | Peak |
|---|---|---|
| Pointer down, or a key press | soft fingertip thud, 2.2ms contact, then a faint tick as the pivot takes up its slack | -23 dB |
| Slow push | barely audible plastic rub that follows the cap's speed | -45 dB |
| Tilt crosses 0, about 262ms | sprung metal contact, modes 2.3 to 6.9kHz, .13ms contact | -17 dB |
| 94% of travel, about 354ms | cap lands on its stop: housing 172 to 545Hz plus cap 870Hz to 7.3kHz, .3ms contact, then two small bounces 13 and 22ms later | -10 dB |

Off is 7% lower and slightly softer than on, and each leans a little to the side that lands. A flip that starts partway lands more quietly, and an interrupted one is cut off. With reduced motion, the snap and landing play at once.

## Behaviour and accessibility

A transparent `<button role="switch">` covers the recess, so click, touch, Space and Enter all work natively. `aria-checked` holds the state. Change `aria-label="Power"` to whatever the switch controls. The focus ring follows the recess.

## Customising

- **Size:** `--size` on `.sk-rocker-switch`, default 256px, the width of the recess. It shrinks to fit narrow screens.
- **LED colour:** `.led-0` to `.led-2`, from core to edge, and `.spill-*`.
- **Body colour:** replace the `.body-*`, `.dish-*` and `.rim-*` stops together, keeping their lightness steps, then `.skirt`, `.gap-*` and `.under-*`, which should be clearly darker than the body.
- **Matte black version**, as in the original reference: body `#5d5f65 #4b4d53 #36383e #282a30 #191a20 #1b1c22`, dish `#191a20 #1c1d23 #23252a #282a2f #2e3035 #3d3f45`, rim `#6c6e75 #47494f #303238`, bounce `#62656e` at .28, front wall `#0c0d10`, gap `#020304`, under `#050609` at .6, LED hole `#0c0d10`, no spill.
- **Starting state:** `on`, `tilt` and `aria-checked` in `mount`.
- **Speed:** scale the times in `FLIP` and set `FLIP_MS` to match.

## Pitfalls

- SVG blurs need `color-interpolation-filters="sRGB"`. Without it, the dish shows stripes and the cast shadow gets a hard edge.
- Strong modes below 600Hz, or decays over about 15ms, make the landing sound like knocking on a wooden box.
- The splines must start and end vertically at the cap's far left and right, or small corners appear there.
- The light inside the dish must be clipped to the dish. Otherwise it smears onto the shoulder.
- The original sits in a dark wall. On a dark surface, darken the recess stops and shadows, or they will look like a pale halo. On a light one, keep the front wall thin, or it becomes a black wedge.
- A white lamp disappears on a pale switch without its dark rim and blue spill. On a black switch, leave out the spill and keep a crisp pinhole.
