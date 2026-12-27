---
name: skeuomorphic-pickup-selector
description: Build the pickup selector, a skeuomorphic three-way guitar toggle switch seen from the front, with an ivory lever, a knurled brushed-brass nut on a navy washer and RHYTHM and TREBLE lettering. Use when the user asks for this component, a variation of it, or a realistic guitar switch, bat-handle toggle, three-position selector, knurled nut, or brushed brass or gold hardware.
---

# Pickup selector

The switch from an electric guitar, seen straight on. An ivory lever leans left (rhythm), stands up towards the viewer (both pickups) or leans right (treble). Turned brass with moving bands of light makes it recognisable.

For general lighting and material rules, see the `skeuomorphic-design` skill.

## Full code

- [references/index.js](references/index.js): markup, lever geometry, motion. Exports `mount(root)`, which returns a cleanup function.
- [references/style.css](references/style.css): brass, pivot ball, shadows, focus ring.
- [references/sound.js](references/sound.js): touch, slip and landing sounds. It imports the sound kit, `sfx.js`, which is in the `skeuomorphic-design` skill's `references/`; copy that too and correct the import path.

Needs a bundler that accepts CSS imports, and Tailwind v4 for a few layout classes. SVG IDs are shared, so it supports one instance per page.

## Anatomy

Units are sixths of a reference pixel; `viewBox="-188 62 1896 1056"`, switch centred on (765, 590). `--u` is one unit in CSS. Back to front:

| Part | Radius | How |
|---|---|---|
| Lettering | cap height 132 | SVG strokes, 17 wide, turned to read upwards |
| Cast shadow | falls to 1050 below centre | tapering shape, vertical fade, blur 60 |
| Washer | 518 | navy to near-black, vertical |
| Nut | 482, valleys 460 | conic gradient, 32 teeth cut with `clip-path` |
| Groove | 374 | dark ring with a soft edge |
| Raised ring: rim, face, lip | 357, 326, 256 | a conic gradient for each of rim and face; vertical for the lip |
| Hole and pivot ball | 241 | radial gradients fading to black |
| Neck, lever, tip | tip 207 leaning, 222 upright | SVG |

## Light

From above. The lever casts a warm shadow 62 units down onto the brass, and the whole switch casts a long, narrowing shadow down the page.

## Colours

| Part | Values |
|---|---|
| Washer | `#343f4d` to `#171513` |
| Brass, lit to shaded | `#fbeec1`, `#dbca97`, `#baa46b`, `#a98d5e`, `#8f6e45` |
| Rim | `#fffaf4` to `#a4875f` |
| Ivory | `#fefffd`, `#d9ddcf`, `#b0aa9a`, warm bounce `#e6cfba` |
| Lettering (`--ink`) | `#2f3634` |

## Key techniques

**Brass is a conic gradient with uneven stops.** Bright bands sit near 340° and 75°, a weaker one near 165°, and browns between 190° and 230°. The rim, face and nut share those angles but not their values, and that small difference makes them separate surfaces. Turning marks are a repeating radial gradient at 3.5% opacity.

**The lever is one outline from one number.** `lean` runs from -1 to 1. The tip is an ellipse 525 units out, the far end a half ellipse 175 units out, joined by straight lines. As it stands up both slide to the centre and the tip grows by 7%, so it reads as coming towards the viewer.

**The horizontal shading never moves.** The ivory uses vertical gradients that ignore the lean. Only the glint on the pivot ball slides, against the lever.

## States and motion

The reference was a still image, so all motion is a design choice.

| State | What changes | Timing |
|---|---|---|
| One position | drags to halfway, then gives way and lands slightly past the stop | 150ms |
| End to end | same curve | 230ms |
| Dragging | follows the pointer, then snaps to the nearest position | direct |
| Reduced motion | jumps | instant |

## Sound

Computed, not sampled: a steel lever in a brass bushing, pushing sprung leaves aside, mounted in wood. Each throw is one buffer timed from the motion curve, and together the slip and landing make the "k-clack" of a guitar toggle.

| Moment | Sound | Peak |
|---|---|---|
| Pointer down | soft fingertip on the ivory tip | -24 dB |
| Lean crosses ±.5, 93ms into one step | leaf slips off its shoulder: metal modes 1.5 to 8.2kHz ringing 5 to 17ms, .16ms contact | -20 dB |
| Lands on an end, 124ms into one step | lever 1.1 to 7.1kHz, wood 148 to 690Hz, .24ms contact, two small bounces, leaf ringing on | -10 dB |
| Lands in the middle | no stop to hit, so lighter: two leaves close about 6ms apart, little wood | -15 dB |
| End to end | slip, a faint middle, slip, landing | -10 dB |
| Dragging | a slip at each shoulder; running into an end sounds as hard as it was pushed | varies |

Rhythm is 5% lower than treble, and each leans slightly to its own side. Letting go close to a stop lands more quietly, a new throw cuts off the last, and with reduced motion the slip and landing play at once.

## Behaviour and accessibility

`role="slider"` with values 0 to 2 and `aria-valuetext` of "Rhythm", "Rhythm and treble" or "Treble". Arrows step, Home and End go to the ends. Clicking a side or its label sends the lever there; clicking where it already is moves it on by one.

## Customising

- **Size:** `--size`, default 256px wide including the lettering, about 143px tall.
- **Metal:** recolour the three conic gradients together, keeping their angles. For chrome or nickel use cool greys and increase the contrast.
- **Lettering:** paths in `RHYTHM` and `TREBLE`; change `NAMES` to match.

## Pitfalls

- Leaf decays much over 20ms turn the landing into a bell.
- Strong turning marks shimmer at small sizes. Keep them barely visible.
- Size the pivot ball's gradients explicitly. The default, farthest corner, lights the whole hole and it stops looking deep.
- Flat-topped teeth look like a gear. The peaks need to be narrow.
- Limit the lettering's mitres, or the M grows spikes.
- The middle position does not appear in the reference. It follows the real switch.
