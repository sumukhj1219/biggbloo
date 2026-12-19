---
name: spill-carousel
description: Creates an image carousel for React (Next.js/Vite) where clicking
  the prev/next arrow spills the next image out from the button like ink,
  with an organic edge that flows around the shapes in the pictures (WebGL,
  no dependencies). Use when the user asks for an image carousel / slider /
  gallery with a liquid, ink, paint-spill, blob or organic reveal transition,
  a carousel that doesn't slide, or images that bloom in from where you click.
---

# Spill Carousel

One portrait photo card in a thin light bezel with soft layered shadows (the
picture sits slightly recessed, the arrow buttons slightly raised), with a round white arrow
button on each side. Clicking an arrow doesn't slide anything: the next image
spills out from that button and floods the card over about a second. The
edge is hard and smooth, and it bends around what's in the pictures. Bright
parts of the old image and dark parts of the new one hold out longer, so the
spill wraps around objects and leaves small islands that pop a moment later.

## How to use

1. Copy `assets/SpillCarousel.tsx` into the user's components folder. It has
   no dependencies (raw WebGL 1).
2. Use it. Images must be same-origin or served with CORS headers. Unsplash's
   CDN works (`https://images.unsplash.com/<photo-id>?w=720&h=960&fit=crop`):

```tsx
<SpillCarousel
  images={[{ src: "/a.jpg", alt: "Goose" }, "/b.jpg", "/c.jpg"]}
  width={340}
  onChange={(i) => console.log(i)}
/>
```

## Props

| Prop | Type | Default | Notes |
|---|---|---|---|
| `images` | `(string \| {src, alt?})[]` | (required) | cover-fit into the card |
| `width` | number | 320 | card width in px; shrinks to fit the parent |
| `aspect` | number | 0.75 | width / height |
| `duration` | number | 1 | seconds per spill |
| `spread` | number | 0.42 | how much image content bends the edge (0 = blob) |
| `wobble` | number | 0.14 | content-independent noise on the edge (3 octaves) |
| `startIndex` | number | 0 | |
| `loop` | boolean | true | false disables the arrow at either end |
| `bezel` | boolean | true | thin light frame (7 px) with drop + inset shadows |
| `onChange` | `(index) => void` | | |

## How it works

- Each image gets two textures: a cover-fit copy at canvas resolution, and a
  small (72 px wide), lightly box-blurred, contrast-stretched brightness map.
  Bilinear sampling of it gives the edge smooth contours that still follow
  details like necks, horns and ridgelines.
- Fragment shader field: `f = d + ramp(d) * (spread * c + wobble * noise)`.
  Here `d` is the distance from the clicked button's centre, normalised to the
  farthest corner. `c = 0.65 * lumaOld + 0.35 * (1 - lumaNew) - 0.5`. The
  `ramp` keeps the start exactly at the button. Pixels show the new image
  where `f < T`, and `T` sweeps the field's real min to max with a sine
  ease-in-out blended with 35% linear.
- The front is inked: a dark rim 1–7 edge-widths inside the spill, and a faint
  shadow up to 14 edge-widths ahead of it on the old image.
- The field's minimum is computed in JS, so there's no dead time at the start
  and nothing left over at the end.
- Clicking during a spill finishes it instantly and starts the next one from
  the new button.
- Arrow keys work when focus is inside. An `aria-live` line announces
  "Image n of m: alt".

## Rules

- Keep `"use client"`. All GL work runs in effects, so render is pure.
- Reduced motion: a plain crossfade over the same duration.
- Cross-origin images need CORS headers (the component sets
  `crossOrigin="anonymous"`), or WebGL can't upload them.

## Tuning

- Edge looks like a plain circle? Raise `spread` (0.5–0.7). For busy photos,
  lower it, or the spill fragments into many islands.
- Too fast or too slow? Change `duration`, and keep the ease-in-out. The area
  grows as r², so any ease-out covers almost the whole card in the first
  third, and the spill reads as a flash.
- Edge too busy or too smooth? The detail comes from the brightness map's
  width (`lw` in `lumaCanvas`, 72) and its blur passes (1). Fewer pixels or
  more passes give smoother blobs.

## Gotchas

- Bounding the threshold with `-(spread + wobble) / 2` left about 20% dead
  time at the start, because the ramp near the origin keeps `f` close to `d`.
  Compute the real minimum instead.
- `ctx.filter = "blur()"` isn't reliable in Safari, so the brightness map is
  blurred by hand.
