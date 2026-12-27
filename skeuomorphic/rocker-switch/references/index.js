import './style.css';
import { playFlip, playPress, warmUp } from './sound.js';

// Everything is drawn from one number: tilt. 1 = right side pressed (on), -1 = left side pressed (off).
// The off pose is the mirror image of the on pose about x = CENTRE.
const CENTRE = 153;

// Outline of the cap's top edge. The x positions are fixed; rocking only moves the heights.
const TOP_X = [30, 33, 40, 55, 75, 95, 115, 135, 153, 171, 191, 211, 231, 251, 266, 273, 276];
const TOP_ON = [75, 60, 48, 33.5, 23.5, 18, 14.3, 12.3, 13.5, 18, 21.8, 24.3, 27.3, 36, 49, 61, 75];
const TOP_LEVEL = [75, 60.5, 48, 32.5, 21.5, 17.3, 17, 18, 18.3, 18, 17, 17.3, 21.5, 32.5, 48, 60.5, 75];

// Outline of the thumb dish, clockwise from bottom centre. It overshoots the cap's top edge and is clipped to it.
const DISH_ON = [
  [188, 106], [165, 103], [140, 96], [122, 85], [111, 70], [107, 52], [109, 36], [116, 23], [127, 14.5], [141, 9],
  [175, 13], [215, 19], [243, 26], [264, 41], [274, 58], [276, 74], [273, 88], [262, 100], [240, 107.5], [214, 108.5],
];
const DISH_LEVEL_HALF = [
  [153, 105], [125, 105], [98, 102.5], [76, 95], [60, 82], [52, 64], [53, 46], [62, 31], [78, 20], [98, 13], [153, 13],
];

// Progress of one flip, measured from the reference: a slow push to the halfway point,
// a snap past centre, then a soft landing with no overshoot. [milliseconds, progress]
const FLIP = [[0, 0], [50, .035], [83, .09], [133, .2], [167, .27], [216, .4], [266, .51], [300, .64], [340, .89], [367, .965], [420, 1]];
const FLIP_MS = 420;

// Depths under the pressed side, when level, and under the raised side
const WALL = [2, 4, 5.5];
const CONTACT = [6, 12, 17];

const PRESS_MS = 90;
const PRESS_TILT = .9; // how far the cap gives under a finger before it flips

const mirror = ([x, y]) => [2 * CENTRE - x, y];
const DISH_OFF = DISH_ON.map((_, i) => mirror(DISH_ON[(DISH_ON.length - i) % DISH_ON.length]));
const DISH_LEVEL = [...DISH_LEVEL_HALF, ...DISH_LEVEL_HALF.slice(1, -1).reverse().map(mirror)];
const TOP_OFF = TOP_ON.toReversed();

// Smooth blend through three poses: off at -1, level at 0, on at 1.
const pose = (off, level, on, t) => level + (on - off) / 2 * t + ((on + off) / 2 - level) * t * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const n = v => v.toFixed(2);

// Catmull-Rom spline as SVG cubic segments. An open spline starts and ends vertically.
function spline(points, closed) {
  const last = points.length - 1;
  const beyond = (end, next) => [next[0], 2 * end[1] - next[1]];
  const at = i => {
    if (closed) return points[(i + points.length) % points.length];
    if (i < 0) return beyond(points[0], points[1]);
    return i > last ? beyond(points[last], points[last - 1]) : points[i];
  };
  let d = '';
  for (let i = 0; i <= last - (closed ? 0 : 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}

function capPath(t) {
  const top = TOP_X.map((x, i) => [x, pose(TOP_OFF[i], TOP_LEVEL[i], TOP_ON[i], t)]);
  return `M30 75${spline(top)}C276 97 259 114 237 114L69 114C47 114 30 97 30 75Z`;
}

function dishPath(t) {
  const points = DISH_ON.map((on, i) => on.map((v, axis) => pose(DISH_OFF[i][axis], DISH_LEVEL[i][axis], v, t)));
  return `M${points[0].map(n).join(' ')}${spline(points, true)}Z`;
}

// The cap's outline with its lower edge dropped by `depth`, more on the raised side than the pressed side.
// Used for the cap's thin front wall and, dropped further, for the shadow right beneath it.
function dropPath(t, [pressed, level, raised]) {
  const left = 114 + pose(pressed, level, raised, t);
  const right = 114 + pose(raised, level, pressed, t);
  return `M30 75C30 97 47 ${n(left)} 69 ${n(left)}L237 ${n(right)}C259 ${n(right)} 276 97 276 75Z`;
}

function flipProgress(ms) {
  if (ms >= FLIP_MS) return 1;
  const i = FLIP.findIndex(([time]) => time > ms) - 1;
  const slope = k => {
    const a = FLIP[Math.max(k - 1, 0)], b = FLIP[Math.min(k + 1, FLIP.length - 1)];
    return k === 0 || k === FLIP.length - 1 ? 0 : (b[1] - a[1]) / (b[0] - a[0]);
  };
  const [[t0, p0], [t1, p1]] = [FLIP[i], FLIP[i + 1]];
  const h = t1 - t0, u = (ms - t0) / h;
  return p0 * (1 + 2 * u) * (1 - u) ** 2 + slope(i) * h * u * (1 - u) ** 2
    + p1 * u * u * (3 - 2 * u) + slope(i + 1) * h * u * u * (u - 1);
}

// Filters must use sRGB: blurring near-black colours in the default linearRGB causes banding and hard edges.
const svg = `
<svg class="absolute inset-0 size-full overflow-visible" viewBox="16 12 274 119" aria-hidden="true">
  <defs>
    <linearGradient id="sk-rocker-well" gradientUnits="userSpaceOnUse" x1="0" y1="15" x2="0" y2="131">
      <stop class="well-0" offset="0"/><stop class="well-1" offset=".3"/><stop class="well-2" offset=".68"/><stop class="well-3" offset="1"/>
    </linearGradient>
    <linearGradient id="sk-rocker-gap" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="80">
      <stop class="gap-0" offset="0"/><stop class="gap-1" offset="1"/>
    </linearGradient>
    <linearGradient id="sk-rocker-body" gradientUnits="userSpaceOnUse" x1="0" y1="12" x2="0" y2="114">
      <stop class="body-0" offset="0"/><stop class="body-1" offset=".13"/><stop class="body-2" offset=".28"/>
      <stop class="body-3" offset=".42"/><stop class="body-4" offset=".6"/><stop class="body-5" offset="1"/>
    </linearGradient>
    <linearGradient id="sk-rocker-dish" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="107">
      <stop class="dish-0" offset="0"/><stop class="dish-1" offset=".18"/><stop class="dish-2" offset=".45"/>
      <stop class="dish-3" offset=".68"/><stop class="dish-4" offset=".84"/><stop class="dish-5" offset="1"/>
    </linearGradient>
    <linearGradient id="sk-rocker-rim" gradientUnits="userSpaceOnUse" x1="0" y1="11" x2="0" y2="76">
      <stop class="rim-0" offset="0"/><stop class="rim-1" offset=".14"/><stop class="rim-2" offset="1"/>
    </linearGradient>
    <linearGradient id="sk-rocker-under" gradientUnits="userSpaceOnUse" x1="0" y1="72" x2="0" y2="112">
      <stop class="under-0" offset="0"/><stop class="under-1" offset="1"/>
    </linearGradient>
    <radialGradient id="sk-rocker-bounce"><stop class="bounce-0" offset="0"/><stop class="bounce-1" offset="1"/></radialGradient>
    <radialGradient id="sk-rocker-led" cy=".38"><stop class="led-0" offset="0"/><stop class="led-1" offset=".55"/><stop class="led-2" offset="1"/></radialGradient>
    <radialGradient id="sk-rocker-spill"><stop class="spill-0" offset=".3"/><stop class="spill-1" offset="1"/></radialGradient>
    <filter color-interpolation-filters="sRGB" id="sk-rocker-blur-05" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation=".5"/></filter>
    <filter color-interpolation-filters="sRGB" id="sk-rocker-blur-1" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="1.1"/></filter>
    <filter color-interpolation-filters="sRGB" id="sk-rocker-blur-2" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <filter color-interpolation-filters="sRGB" id="sk-rocker-blur-5" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="4.5"/></filter>
    <filter color-interpolation-filters="sRGB" id="sk-rocker-blur-10" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="9"/></filter>
    <linearGradient id="sk-rocker-fade" gradientUnits="userSpaceOnUse" x1="0" y1="26" x2="0" y2="62">
      <stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/>
    </linearGradient>
    <mask id="sk-rocker-lower" maskUnits="userSpaceOnUse" x="0" y="0" width="306" height="130">
      <rect width="306" height="130" fill="url(#sk-rocker-fade)"/>
    </mask>
    <linearGradient id="sk-rocker-fade-up" href="#sk-rocker-fade" gradientUnits="userSpaceOnUse" x1="0" y1="78" x2="0" y2="42"/>
    <mask id="sk-rocker-upper" maskUnits="userSpaceOnUse" x="0" y="0" width="306" height="130">
      <rect width="306" height="130" fill="url(#sk-rocker-fade-up)"/>
    </mask>
    <clipPath id="sk-rocker-clip"><path data-cap/></clipPath>
    <clipPath id="sk-rocker-dish-clip"><path data-dish/></clipPath>
  </defs>

  <rect class="lip" x="16" y="16.3" width="274" height="116" rx="57"/>
  <rect class="well" x="16" y="15" width="274" height="116" rx="57"/>
  <ellipse class="cast" cy="126" ry="17" filter="url(#sk-rocker-blur-10)"/>
  <path class="contact" filter="url(#sk-rocker-blur-5)"/>
  <path class="skirt" filter="url(#sk-rocker-blur-05)"/>
  <path class="gap" data-cap/>

  <path class="body" data-cap/>
  <g clip-path="url(#sk-rocker-clip)">
    <ellipse class="shoulder" cx="34" cy="60" rx="46" ry="36" fill="url(#sk-rocker-bounce)"/>
    <ellipse class="shoulder" cx="272" cy="60" rx="46" ry="36" fill="url(#sk-rocker-bounce)"/>
    <!-- The dish edge melts into the ridge at the top and sharpens towards its lower lip -->
    <g mask="url(#sk-rocker-upper)"><path data-dish fill="url(#sk-rocker-dish)" filter="url(#sk-rocker-blur-5)"/></g>
    <g mask="url(#sk-rocker-lower)"><g filter="url(#sk-rocker-blur-1)">
      <path data-dish fill="url(#sk-rocker-dish)"/>
      <g clip-path="url(#sk-rocker-dish-clip)"><ellipse class="bounce" cy="78" rx="58" ry="44" fill="url(#sk-rocker-bounce)"/></g>
    </g></g>
    <path class="under" data-cap filter="url(#sk-rocker-blur-2)"/>
    <path class="rim" data-cap/>
  </g>

  <g class="led">
    <circle class="led-hole" r="2.4"/>
    <circle class="led-glint" cx=".2" cy="-.4" r=".9"/>
    <g class="led-light"><circle r="6.5" fill="url(#sk-rocker-spill)"/><circle class="led-hole" r="3.5"/><circle class="led-lamp" r="2.9"/></g>
  </g>
</svg>`;

// The moments of a flip that make a sound, read from the same curve that moves the cap
function flipSound(on, from, instant) {
  const to = on ? 1 : -1;
  const position = ms => from + (to - from) * flipProgress(ms);
  const crossed = from * to < 0;
  let snap = 0;
  while (crossed && position(snap) * to < 0) snap++;
  let land = 0;
  while (flipProgress(land) < .94) land++;
  return {
    on,
    travel: Math.abs(to - from) / 2,
    snapAt: crossed ? (instant ? .004 : snap / 1000) : null,
    landAt: instant ? .03 : land / 1000,
    speed: s => instant ? 0 : (flipProgress(s * 1000 + 8) - flipProgress(Math.max(0, s * 1000 - 8))) / .12, // peaks near 1 in the snap
  };
}

export default function mount(root) {
  root.className = 'sk-rocker-switch relative select-none';
  root.innerHTML = `
    ${svg}
    <button type="button" role="switch" aria-checked="true" aria-label="Power"
      class="absolute inset-0 size-full cursor-pointer touch-manipulation rounded-full"></button>`;

  const $ = selector => root.querySelector(selector);
  const button = $('button');
  const caps = root.querySelectorAll('[data-cap]');
  const dishes = root.querySelectorAll('[data-dish]');
  const [skirt, contact, cast, bounce, led, light] = ['.skirt', '.contact', '.cast', '.bounce', '.led', '.led-light'].map($);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let on = true;
  let tilt = 1;
  let frame = 0;

  function draw() {
    const cap = capPath(tilt);
    for (const el of caps) el.setAttribute('d', cap);
    const bowl = dishPath(tilt);
    for (const el of dishes) el.setAttribute('d', bowl);
    skirt.setAttribute('d', dropPath(tilt, WALL));
    contact.setAttribute('d', dropPath(tilt, CONTACT));
    // The raised side throws the longer shadow, so the shadow moves against the press.
    cast.setAttribute('cx', n(CENTRE - 20 * tilt));
    cast.setAttribute('rx', n(108 - 14 * Math.abs(tilt)));
    cast.style.opacity = n(.55 + .45 * Math.abs(tilt));
    // Light collects against the raised wall of the dish.
    bounce.setAttribute('cx', n(CENTRE - 34 * tilt));
    bounce.style.opacity = n(Math.abs(tilt));
    led.setAttribute('transform', `translate(${n(pose(174, 215.2, 239, tilt))} ${n(pose(55.5, 61, 70.3, tilt))})`);
    // The contact closes just past centre, so the lamp follows the mechanism and not the click.
    const lit = clamp((tilt + .42) / .7, 0, 1);
    light.style.opacity = n(lit * lit * (3 - 2 * lit));
  }

  function rockTo(target, duration, progress) {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) { tilt = target; draw(); return; }
    const from = tilt;
    const start = performance.now();
    const step = now => {
      const elapsed = clamp(now - start, 0, duration);
      tilt = from + (target - from) * progress(elapsed);
      draw();
      if (elapsed < duration) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  const rest = () => (on ? 1 : -1);
  const settle = ms => 1 - (1 - ms / PRESS_MS) ** 2;
  let pressed = false;
  let hush = () => {}; // cuts off a flip that is interrupted

  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    pressed = true;
    playPress();
    rockTo(rest() * PRESS_TILT, PRESS_MS, settle);
  });
  const release = () => {
    if (!pressed) return;
    pressed = false;
    playPress(.4);
    rockTo(rest(), PRESS_MS, settle);
  };
  button.addEventListener('pointerleave', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('click', () => {
    if (!pressed) playPress(); // from the keyboard, nothing has touched the cap yet
    pressed = false;
    on = !on;
    hush();
    hush = playFlip(flipSound(on, tilt, reducedMotion.matches));
    button.setAttribute('aria-checked', String(on));
    rockTo(rest(), FLIP_MS, flipProgress);
  });

  draw();
  warmUp();
  return () => { cancelAnimationFrame(frame); hush(); };
}
