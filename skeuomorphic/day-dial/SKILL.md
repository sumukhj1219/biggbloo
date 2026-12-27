---
name: skeuomorphic-day-dial
description: Build the day dial, a skeuomorphic brushed-steel rotary knob inside a ring of ticks and nine food and leisure icons from 08:00 to 01:00, where the icon the knob points at turns to polished silver. Use when the user asks for this component, a variation of it, or a realistic volume knob, rotary dial, timer, thermostat, spun or brushed metal knob, or icons that turn metallic when selected.
---

# Day dial

A heavy brushed-steel knob, like one from a good amplifier, that picks a time of day. Printed icons run round it from breakfast to late-night music. Whichever one it points at lifts off the page as polished silver.

For general lighting and material rules, see the `skeuomorphic-design` skill.

## Full code

- [references/index.js](references/index.js): markup and behaviour. Exports `mount(root)`, which returns a cleanup function.
- [references/icons.js](references/icons.js): the nine icons and their positions.
- [references/style.css](references/style.css): steel, shadows, printed and silver icon states.
- [references/sound.js](references/sound.js): detent, end stop and grab sounds. It imports the sound kit, `sfx.js`, which is in the `skeuomorphic-design` skill's `references/`; copy that too and correct the import path.

Needs a bundler that accepts CSS imports, and Tailwind v4 for a few layout classes. SVG IDs are shared, so it supports one instance per page.

## Anatomy

Units are reference pixels; `viewBox="50.7 1 276 217"`, knob centred on (188.7, 139.3). `--u` is one unit in CSS. Back to front:

| Part | Radius | How |
|---|---|---|
| Ticks | 95.8 to 101.8 | 101 lines, 2.7° apart, from -135° to 135°; every tenth is dark |
| Icons | about 110 to 125 | one per dark tick, from -108° to 108°, always upright |
| Cast shadow | 68 | three `box-shadow`s, offsets 2, 8 and 18 |
| Chamfer | 69.7 | conic gradient |
| Face | 65.3 | conic gradient, fine concentric grooves, brighter centre |
| Turning layer | 65.3 | pointer mark and a faint band of radial scratches |

## Light

From above. The chamfer is white at the top, black at both sides just below the middle, and mid grey underneath.

## Colours

| Part | Values |
|---|---|
| Steel face | `#dcdcdb` at 0°, `#777779` at 70°, `#b8b7b7` at 105°, `#d7d8d9` at 180°, `#5c5a5d` at 230°, `#b1b1ad` at 270°, `#858687` at 290° |
| Chamfer | `#f8f7f4`, `#1b1b19` at 95°, `#747577` at 188°, `#171614` at 264° |
| `--ink`, printed icons and dark ticks | `#64615c` |
| `--tick` | `#aeaba5` |
| Silver | `#ffffff`, `#b4b8bd`, horizon `#83878d`, `#f4f5f7`, `#8f9399`, edge `#4c4f54` |

The reference has pale ticks on a taupe panel. On `#f2f2f2` they are mid grey, still lighter than the icons.

## Key techniques

**Only the pointer and scratches turn.** The bright and dark wedges are reflections of the room, so the face and chamfer never rotate. Rotating them is the quickest way to make a metal knob look fake.

**Silver on a pale page needs a dark edge.** Each icon is drawn twice, printed and silver, and the two crossfade. The silver copy has a gradient with a hard horizon line. An SVG filter grows its outline by .45 for a dark hairline and adds a small shadow below. Without the hairline, its highlights vanish into the page.

**One drawing serves both versions.** Shapes inherit their fill, lines have class `line`, and thin gaps have class `cut`: page colour when printed, dark grey when silver.

## States and motion

The reference was a still image, so all motion is a design choice.

| State | What changes | Timing |
|---|---|---|
| Dragging | knob follows the pointer's change in angle, stops hard at both ends | direct |
| Released within 5° of an icon | settles onto it | about 120ms, ease-out |
| Icon clicked | knob turns to it | 110ms plus 2.6ms per degree, ease-out |
| Icon indicated | turns silver and grows to 114% with a slight overshoot | 160ms fade, 220ms scale |
| Reduced motion | jumps | instant |

The nearest icon is always the silver one, so there is exactly one at any angle. Changeover is halfway between two icons.

## Sound

Computed, not sampled: a heavy steel knob with a sprung ball that drops into a fine notch at every tick and a deep one at every icon.

| Moment | Sound | Peak |
|---|---|---|
| Knob grabbed | two soft fingertips | -27 dB |
| Every tick, 2.7° | tick: steel, 2.6 to 10.4kHz, dead within 6ms | -25 dB |
| Every tenth tick: icons and both ends | tock: 255Hz to 5.1kHz, .32ms contact, the ball seating 4.5ms later | -16 dB |
| Running into an end | solid steel, 205Hz to 6.2kHz, ringing 10 to 24ms, by speed | up to -12 dB |

- **Detents fall .5° before their mark**, so an eased turn that ends on an icon still clicks as it arrives.
- **A detent must be left before it sounds again.** `seated` holds the current one, so a trembling hand does not rattle it.
- **Self-driven turns** (an icon click, keys) solve the easing for the time of each detent and render them as one buffer. The ticks spread out as the knob slows.
- **Dragged turns** spread the detents crossed between two pointer events over the time between them.
- **Fast turns** hit harder, but ticks closer than 22ms are turned down and any closer than 5ms are dropped, or they pile up into a roar.
- Ticks and tocks come from banks of 8 and 5 variations. With reduced motion, only the arrival sounds.

## Behaviour and accessibility

`role="slider"`, 0 to 100, with `aria-valuetext` such as "13:05, juice". Arrows move one tick (about ten minutes), Page Up and Page Down go to the next icon, Home and End go to the ends.

## Customising

- **Size:** `--size`, default 256px wide and about 201px tall.
- **Icons:** edit `ICONS`: `name`, `at` for the centre, and `art` drawn around (0, 0), roughly 25 units across. For a different number, change `MAJOR` and the offset of 4 in `iconAngle` and the clamps.
- **Range:** `START_HOUR`, `HOURS` and the two printed labels.
- **On another background:** set `--page`, `--ink` and `--tick`.

## Pitfalls

- Do not name parts `ring` or `shadow`: Tailwind generates utilities for both, and one drew a black outline round the knob.
- Fine radial and concentric lines together make moiré patterns. Keep each at about 6% opacity.
- Ignore pointer movement very close to the centre, where a tiny move is a huge change in angle.
- The white top of the chamfer disappears on a pale page without a thin grey outline.
