---
name: skeuomorphic-smiley-display
description: Build the smiley display, a skeuomorphic handheld LED matrix device seen in perspective, with a live dotted smiley, a side panel with chrome handle and gold controls, an orange flex cable and a coiled rubber cord. Use when the user asks for this component, a variation of it, or a realistic LED matrix, dot display, retro gadget, coiled cable or device in 3D perspective.
---

# Smiley display

A black LED panel floating at an angle, with a smiley made of glowing yellow dots. Dense hardware on its side and underside contrasts with the plain screen. The smiley is live: it blinks, its eyes follow the pointer, and it changes expression. The two gold controls on the side work: one sets it bouncing, the other changes the LED colour.

For general lighting and material rules, see the `skeuomorphic-design` skill.

## Full code

- [references/index.js](references/index.js): behaviour. Exports `mount(root)`, which returns a cleanup function.
- [references/screen.js](references/screen.js): the LED matrix, its projection and the expressions.
- [references/hardware.js](references/hardware.js): the SVG body, side panel, connector and cable.
- [references/style.css](references/style.css): cable strokes, lamp, focus rings.
- [references/sound.js](references/sound.js): the controls, relay and buzzer. It imports the sound kit, `sfx.js`, which is in the `skeuomorphic-design` skill's `references/`; copy that too and correct the import path.

Needs a bundler that accepts CSS imports, and Tailwind v4 for a few layout classes. IDs and dot state are shared, so it supports one instance per page.

## Anatomy

All coordinates are the pixels of the reference photo, `viewBox="78 30 294 575"`. From back to front:

| Part | How it is drawn |
|---|---|
| Cast shadow | body outline, blur 14, 20% |
| Cable | stroked paths, see below |
| Underside, rounded foot, gold print | polygons, horizontal gradient lightest near the socket |
| Edge connector, orange flex roll | teeth generated along a line; roll shaded across its width, with a dark open end |
| Socket with gold ring | horizontal gradient |
| Latch | dark plate with two bright bars |
| Frame edge, groove, side panel | vertical gradients, light at the top |
| Side panel details | kana, handle, two gold controls, label, red lamp |
| Screen | canvas, over the SVG |

## Key techniques

**Perspective comes from four corners.** The face is the quadrilateral `(90,106.5) (322.5,32.5) (322.5,349) (81,401)`. A projective transform maps flat positions onto it, so dots shrink and converge correctly. Artwork is designed flat and never drawn skewed by hand.

**The LED matrix** is 70 x 72, with alternate rows shifted by half a dot. Three layers: dark holes (radius .34 of the pitch, `#0a0a0b`) on a `#343435` to `#272728` panel; a wash under each lit dot (radius .68, `#413907` for yellow); then the dot itself (radius .29, `#f3ecae` for yellow). **The wash is what makes the dots look lit and not painted.** The panel is drawn once and reused, and dots are filled in ten brightness groups, so thousands stay cheap.

**Expressions are functions** of a position inside the unit circle that say which dots are dark. Each dot then moves towards its own target brightness, 70ms up and 170ms down, so every change dissolves like real LEDs without separate animations. While the smiley moves, dark features inside it clear in 30ms; at 170ms the thin mouth washes out. Dots it leaves behind keep the slow fade, which gives a trail.

**Side details are drawn flat, then placed.** The controls are true circles under `matrix(.63 .265 0 1 344.5 y)`, which foreshortens and skews them, so the dial can simply rotate and still look right in perspective. Its shadow, gold and highlight strokes rotate separately inside fixed offsets, which keeps the highlight on the lit side. The label uses `matrix(1 .38 0 1 x y)`. The kana uses `matrix(0 -1.22 .98 .42 338 145.5)` to read upwards.

**The coiled cable** is a table of turns: left end, right end and bow. Back halves are drawn first, then the neck, then front halves from top to bottom so each overlaps the last. Every tube is one path stroked four times, 11.4 dark, 9.4 body, 4 lighter and shifted up, 1.1 highlight in the middle only. Slight blurs on the inner strokes stop it looking like a cartoon.

## States and motion

The reference was a still image, so all motion is a design choice.

| State | What happens |
|---|---|
| Idle | blinks every 2.6 to 5.8 seconds for 130ms |
| Pointer moves | eyes follow, up to a tenth of the face radius |
| Screen clicked | next expression: smiling, winking, surprised, in love |
| ✕ pressed | mark sinks in 60ms, face lights amber, smiley bounces off the screen edges at .23 widths and .17 heights a second, looking where it goes; pressed again, it glides home |
| Dial pressed | turns one 36° notch in 200ms with a slight overshoot; LEDs blend to the next of five colours |
| Lamp clicked | power off: dots fade, red lamp goes dark |
| Reduced motion | no blinking or eye movement; changes are instant; ✕ moves the smiley to the middle and back |

Five notches of 36° make a half turn, after which the bar looks the same as at the start, so the dial position always matches the colour. The animation loop stops whenever nothing is changing.

## Sound

Computed. The push button is matched to recordings of small latching buttons (centred near 5.5kHz, faint 26ms tail) and the dial to a rotary selector (fuller, centred near 2.4kHz, two hits about 27ms apart). The buzzer is a design choice, suggested by the "tune" label.

| Moment | Sound | Peak |
|---|---|---|
| Screen pressed | fingertip on a thin panel | -24 dB |
| Expression changes | buzzer phrase of one to three notes, one phrase per expression; a new one cuts off the last | -28 dB |
| ✕ pressed | cap lands at 12ms; when it locks, a steel catch hooks in 14ms later | -9 dB |
| ✕ released | cap returns at 40ms; fuller when the catch lets go | -17 or -14 dB |
| Dial pressed, then released | finger and thumb; then the ball drops at 40ms and the dial seats at 67ms, where its overshooting curve first reaches the mark | -32, -10 dB |
| Loose smiley touches an edge | 26ms pip, 1175Hz at the sides and 880Hz at top and bottom, panned to where it is | -36 dB, each quieter, silent after ten |
| Lamp clicked | smaller button, then a muffled relay about 20ms after the switch; softer when switching off | -12, -22 dB |

The times come from the curve `cubic-bezier(.3, 1.5, .5, 1)`; if it or its durations change, change `DOWN_AT`, `UP_AT` and `NOTCH`. Taps shorter than 60ms still get both halves. With the power off, the disabled controls are silent. Blinking, eye movement and the cable make no sound.

## Behaviour and accessibility

Four native buttons. The screen button is clipped to the panel's outline, and its label names the current expression. ✕ uses `aria-pressed`, and the dial's label names the colour. Their clickable areas are 44px wide and meet halfway between the two. All three are disabled when the power is off. The power button is `role="switch"`; the lamp is only 6px wide, so its clickable area is a 44px circle.

## Customising

- **Size:** `--size`, default 256px wide and about 501px tall.
- **Expressions:** add to `EXPRESSIONS`. Coordinates run from -1 to 1 across the face.
- **LED colour:** edit `COLOURS`, keeping each wash a very dark version of its dot's hue. With a different number of colours, set the notch angle in the CSS to 180° divided by that number.
- **Buzzer:** edit `PHRASES`, one entry per expression, so a new expression needs its own. To remove it, drop the `playPhrase` and `playPip` calls.
- **Other artwork:** replace the test in `draw`. Each dot has its flat position `u, v`, from 0 to 1.

## Pitfalls

- Outlining the unlit holes causes shimmering patterns at small sizes. Use plain dark dots and draw the canvas at twice its size.
- Round line ends on a coil look like separate sausages unless the tube is nearly as thick as the turn spacing and the back halves are visible.
- The photo's cable runs out of frame. Here it fades out at the bottom.
- The tiny label was unreadable in the reference, so "SMILE TUNE" is a stand-in.
