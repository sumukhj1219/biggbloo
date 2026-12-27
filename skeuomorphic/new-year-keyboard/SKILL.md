---
name: skeuomorphic-new-year-keyboard
description: Build the new year keyboard, a skeuomorphic four-key macro pad with sculpted lime and pink keycaps, wired by a wood-grain ribbon to a tilted metal display that types "2027" and then "happy new year!", with a braided cord that sways. Use when the user asks for this component, a variation of it, or realistic keycaps, a mechanical keyboard, macro pad, typing display, braided cable or USB plug.
---

# New year keyboard

Two satin metal boxes float at an angle: a dark display above, and a keyboard with four glossy keycaps below. Neutral metal makes the lime and pink stand out. Pressing a key pushes the whole device down, not only the key, and the cord swings after it. That gives it weight.

For general lighting and material rules, see the `skeuomorphic-design` skill.

## Full code

- [references/index.js](references/index.js): typing, movement and input. Exports `mount(root)`, which returns a cleanup function.
- [references/artwork.js](references/artwork.js): the SVG and its measured coordinates.
- [references/shapes.js](references/shapes.js): rounded polygons, convex hull, curves.
- [references/glyphs.js](references/glyphs.js): digits and letters as strokes.
- [references/style.css](references/style.css): all colours, strokes and clickable areas.
- [references/sound.js](references/sound.js): key and display sounds. It imports the sound kit, `sfx.js`, which is in the `skeuomorphic-design` skill's `references/`; copy that too and correct the import path.

Needs a bundler that accepts CSS imports, and Tailwind v4 for a few layout classes. SVG ids are shared, so it supports one instance per page.

## Anatomy

Coordinates are the pixels of the reference video, `viewBox="4 116 400 362"`. From back to front:

| Part | How it is drawn |
|---|---|
| Page shadow | both outlines, blur 11, 20%, moved 17 down and 5 left |
| Cord | three stretches: top, lower loop, and the piece between the boxes |
| Ribbon | orange gradient, dark under the display, with 19 fine grain lines that bend most in the middle |
| Display | solid, face `#8f9191`, groove, darker inset, screen `#212322` |
| Base | solid, face `#c6cccc`, groove, inset, black well |
| Keycaps | see below |
| Plug and boot | gradient with a hard crease; boot is one path stroked five times |

## Key techniques

**A solid is the hull of its front and back outlines.** Trace the front face as four corners with radii, copy it along a depth vector, and fill the convex hull of both with the side colour. The display's depth is `(-15.5, 2)` and the base's is `(-11, 25)`. The seam is the same outline part of the way along.

**Keycaps** use the same idea with two different outlines, a small top face and a wider skirt:
1. The hull, in the left face's colour.
2. The front face, fading in across about 7 units, which makes a soft moulded crease. It darkens to 58% at the bottom.
3. The top face, pale on the left and saturated on the right.
4. A light rim just inside the top face's edge. **This is what makes the plastic look glossy and moulded.**
5. The digit, thin and slightly transparent, over a soft dish.

All caps share one top face. `turn` pulls in the left corners of keys further right, because the camera sees less of their left side. Without it, each key covers its neighbour.

**Sinking into the well.** Keys are clipped by the well's front edge but may stand above its back edge. A dark overlay from the lower left follows the key's depth.

**Braided cord.** A dark stroke whose edge is finely dashed gives a woven outline. Two offset strands carry pale stretches made of tiny dashes, out of step with each other, and a thin dotted line runs along each.

**Lettering is drawn as strokes**, so it looks the same whichever fonts are installed. The display's text is flat artwork placed with one `matrix()`.

## Motion

Measured from the video.

| Movement | Value |
|---|---|
| Key | `(-6, 13.5)` along the base's depth; time constant 24ms down, 42ms up; at least 80ms down |
| Whole device | `(-3.2, 8)`, display `(-1, 8)`; 62ms down, 80ms up; at least 240ms down |
| Digit appears | 60ms after the press, as the key bottoms out |
| Cursor | returns after 290ms, then switches every 430ms |
| Demo | one key every 620ms |
| Full year to greeting | 580ms, then one letter every 75ms |
| Cord | spring, stiffness 210, damping 7; free points move most, the far right end is fixed |

"Time constant" means the time to cover 63% of the remaining distance. All movement reads three numbers, `depth`, `dip` and `sway`, and the loop stops when they settle.

## Sound

Computed, but matched to recordings of real mechanical keys: hard caps on clicky switches. Real keys have almost nothing below 700Hz. Their energy is spread from 1 to 14kHz, centred near 5.5kHz, and each hit falls 20 dB within 5 to 10ms, leaving a very faint tail.

| Moment | Sound | Peak |
|---|---|---|
| Half way down, 17ms | click bar: 44 modes, 1.8 to 14.5kHz | -14 dB |
| Three quarters down, 34ms | cap meets the plate: 52 modes, 0.95 to 14.5kHz, plus 12 faint ones ringing about 21ms. One edge lands 4ms early, and a small bounce follows | -5 dB |
| A third of the way up, 18ms after release | click bar resets | faint |
| Nearly up, 53ms after release | stem meets its housing: 44 modes, 1.1 to 14kHz | -11 dB |
| Each greeting letter | a barely audible tick | -29 dB |

- **Every mode set is a dense `cluster()`**, struck for only .05ms. With a handful of separate modes, or a longer contact, a key sounds like a knock on wood.
- Each key has its own cluster, so its own voice, and its own place from left to right. Force varies by 12%.
- The hit lands at 76% of travel, not at the end: the movement slows so much there that waiting for it feels late.
- The demo types at 70% force. It is silent if the browser has not yet allowed sound.
- Releases sound when the key actually rises, so a held key stays quiet until let go. Fast presses overlap and are never cut off; only the greeting is, when interrupted.
- With reduced motion, keys still sound but the greeting, shown at once, does not.

## Behaviour and accessibility

- The demo plays once on load. Any press takes over.
- Keys are four native buttons, each named by its digit, about 40 x 47px. Holding one keeps it down.
- The number keys 2, 0 and 7 on a real keyboard work anywhere on the page. The left 2 is used first and the right 2 for the third digit.
- Typing 2027 brings the greeting. Any other four digits stay until the next press.
- A status region announces what the display shows.
- With reduced motion, the greeting is shown at once, nothing moves, and typing still works.

## Customising

- **Size:** `--size`, default 256px wide and about 232px tall.
- **Another year:** change the digits in `KEYS`, and add any missing ones to `DIGITS`, which has 0, 2, 5 and 7. The greeting follows `KEYS`. The reference video showed 2025.
- **Greeting:** `GREETING`; add missing letters to `LETTERS`. About 15 letters fit beside the smiley.
- **Key colours:** edit the `lime-…` and `pink-…` stops. Keep the order rim lightest, then top, side, front.

## Pitfalls

- Class names on gradient stops are matched by `querySelector` too. Here moving groups are named `part-…` to keep them apart.
- Even dashes across a cord look like a ladder. Keep the gaps very small and stagger the strands.
- Extend a swinging cord's ends well behind the parts that hide them.
- The video's cord runs out of frame. Here it fades out at the right.
