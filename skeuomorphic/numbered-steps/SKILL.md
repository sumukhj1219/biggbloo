---
name: skeuomorphic-numbered-steps
description: Build the numbered steps control, a skeuomorphic row of satin grey round buttons sitting in carved wells, joined by engraved grooves, with the selected number lit from behind. Use when the user asks for this component, a variation of it, or a realistic stepper, pagination, page selector or numbered button row.
---

# Numbered steps

Four round satin buttons, each sitting in a well cut into the page and joined by thin engraved grooves. The selected number glows white, as if lit from behind. Everything is monochrome, so depth comes only from light and shadow.

For general lighting and material rules, see the `skeuomorphic-design` skill.

## Full code

- [references/index.js](references/index.js): markup, and when each sound plays. Exports `mount(root)`, which returns a cleanup function.
- [references/style.css](references/style.css): all shading and states.
- [references/sound.js](references/sound.js): press, release and relay sounds. It imports the sound kit, `sfx.js`, which is in the `skeuomorphic-design` skill's `references/`; copy that too and correct the import path.

Needs a bundler that accepts CSS imports, and Tailwind v4 for a few layout classes. State is handled by native radio inputs and CSS; JavaScript only adds sound. For several on one page, give each group its own radio `name`.

## Anatomy

`--u` is one unit, and the whole row is 256 units wide.

| Part | Size | Finish |
|---|---|---|
| Well | 55 across | concave, cut into the page |
| Cap | 39 across, 1 above the well's centre | gently domed satin |
| Groove | 12 x 6 between wells | engraved line |
| Digit | 20.5 font size, about 15 tall, bold humanist sans | dark and engraved, or white and lit |

## Light

Directly above. The well is dark at the top and light at the bottom; the cap is the reverse. **At the top, the cap's bright edge meets the well's darkest part. At the bottom, the cap's shadow falls on the well's lightest part.** Those two contrasts create the depth.

## Colours

| Part | Top to bottom |
|---|---|
| Page | `#f2f2f2` |
| Well | `#bcbcbc`, `#c4c4c4`, `#d4d4d4`, `#e2e2e2`, `#ebebeb`, then a white lip |
| Cap | `#d0d0d0`, `#c4c4c4`, `#bcbcbc`, `#b3b3b3` |
| Groove | `#b9b9b9` line, `#cfcfcf` to `#dadada`, white line |
| Digit | `#404040`, or `#fff` when lit |

## Key techniques

**The well belongs to the page.** Its tones step down from the page colour and return almost to it at the bottom. On another background, shift all five stops by the same amount; keeping fixed greys makes it look like a disc lying on top.

**The cap's shadow is a crescent.** A tight shadow offset 1.4 units with 0.9 blur gives the dark edge, a wider one falls onto the well floor, and a faint one with no offset darkens the gap at the sides.

**The lit digit is a second copy** on top of the dark one, with two white text shadows and a faint radial light on the cap. Crossfading opacity is smoother than animating text shadows. The cap must stay mid-grey, or the white digit disappears.

## States and motion

| State | What changes | Timing |
|---|---|---|
| Pressed | cap sinks 1.5 units, its shadow closes up, top edge dims | 60ms down, 220ms back |
| Selected | digit lights up | 120ms on, 320ms off |
| Focused | dark ring around the well | instant |
| Reduced motion | no travel, shadow still changes | |

The reference was a still image, so these timings are design choices and not measurements.

## Sound

Computed, and matched to recordings of lit lift buttons, which are the same object: round caps in a panel, lit from behind. Their energy is spread evenly from 100Hz to 5.5kHz and centred near 1.8kHz. That is much fuller than a keyboard key, because the panel answers too.

| Moment | Sound | Peak |
|---|---|---|
| Pointer down | fingertip | faint |
| 17ms, cap three quarters down | dome snaps about 6ms early, cap seats, one small bounce; a faint panel tail of about 34ms | -9 dB |
| 62ms after release | dome lets go on the way, then the cap meets its rim | -15 dB |
| Selection changes | relay behind the panel, two muffled ticks 4.5ms apart | -22 dB |

Pressing the step that is already lit presses and releases, but no relay sounds, because no light moves. Arrow keys move the light without pressing a cap, so only the relay sounds. A tap shorter than 60ms still gets both halves. Each button has its own cluster and its own place from left to right. If you change the cap's transitions, change `DOWN_AT` and `UP_AT` to match.

## Behaviour and accessibility

A radio group: click, tap, or use the arrow keys. Each step's clickable area extends 8px above and below the well and halfway along each groove, because the wells are only 55px across at the default size. The white digit has low contrast by design, so the selection is also exposed through the native checked state. For real page navigation, use links with `aria-current="page"` and style that instead of `:checked`.

## Customising

- **Size:** `--size`, default 256px for four steps, which makes one unit one pixel. It shrinks to fit narrow screens.
- **Number of steps:** change `COUNT`, and replace `256` in `--u` with `67 * COUNT - 12`.
- **Lit colour:** change `#fff` in `.lit` and its shadows.

## Pitfalls

- Copying the reference's well greys directly onto a lighter page makes the wells look stuck on.
- Too dark a crescent makes the cap look as if it is floating.
- Highlights barely show on `#f2f2f2`. The white lip works only because the well beside it is slightly darker.
