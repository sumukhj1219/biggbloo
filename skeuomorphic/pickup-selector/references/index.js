import './style.css';
import { playSlip, playThrow, playTouch, warmUp } from './sound.js';

// Drawn from one number: lean. -1 = rhythm (left), 0 = both, 1 = treble (right).
// Units are sixths of a reference pixel; the switch is centred on CX, CY.
const CX = 765, CY = 590;
const VIEW = { x: -188, y: 62, w: 1896, h: 1056 };
const NAMES = ['Rhythm', 'Rhythm and treble', 'Treble'];
const TEETH = 32;
const SNAP_MS = 150; // one detent to the next
const TWO_STEP_MS = 230;
const SHOULDERS = [-.5, .5]; // where the lever gives way from one position to the next

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const n = v => v.toFixed(1);
// Drags, gives way, then lands a touch past the stop and settles
const snap = p => (p < .62 ? .5 * (p / .62) ** 2.4 : 1 + .5 * (((p - .62) / .38 - 1) ** 3) + .05 * Math.sin((p - .62) / .38 * Math.PI));

// A lever let go close to its stop lands more quietly than a full throw.
const throwForce = distance => .3 + .7 * Math.min(1, distance);

// The moments of a throw that make a sound, read from the same curve that moves the lever
function throwSound(from, to, ms) {
  const lean = t => from + (to - from) * snap(t / ms);
  const crossing = at => {
    if ((from - at) * (to - at) >= 0) return null;
    let t = 0;
    while (t < ms && (lean(t) - at) * (to - at) < 0) t++;
    return t / 1000;
  };
  let landing = 0;
  while (landing < ms && snap(landing / ms) < 1) landing++;
  return {
    to,
    slips: SHOULDERS.map(crossing).filter(t => t !== null),
    passAt: crossing(0),
    landAt: landing / 1000,
    force: throwForce(Math.abs(to - from)),
  };
}

// Knurled edge: sharp valleys, slightly blunt peaks
const knurl = Array.from({ length: TEETH * 4 }, (_, i) => {
  const angle = (Math.floor(i / 4) + [0, .41, .5, .59][i % 4]) / TEETH * 2 * Math.PI;
  const radius = [.954, .994, 1, .994][i % 4] * 50;
  return `${(50 + radius * Math.sin(angle)).toFixed(2)}% ${(50 - radius * Math.cos(angle)).toFixed(2)}%`;
}).join(',');

// The tip comes towards you as it stands up, and narrows slightly as it leans away
function tipSize(lean) {
  const r = 222 - 15 * Math.abs(lean);
  return { r, rx: r * (1 - .045 * Math.abs(lean)) };
}

// The lever's outline: the round tip and the far end, joined by straight sides
function leverPath(lean) {
  const reach = Math.abs(lean), side = lean < 0 ? 0 : 1;
  const { rx, r } = tipSize(lean);
  const tip = CX + 525 * lean, end = CX + 175 * lean;
  return `M${n(tip)} ${n(CY - r)}L${n(end)} ${CY - 187}A${n(187 - 22 * reach)} 187 0 0 ${side ? 0 : 1} ${n(end)} ${CY + 187}L${n(tip)} ${n(CY + r)}A${n(rx)} ${n(r)} 0 0 ${side ? 0 : 1} ${n(tip)} ${n(CY - r)}Z`;
}

const stops = list => list.map(([at, colour, opacity = 1]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${opacity}"/>`).join('');
const blur = (id, amount) => `<filter id="sk-pickup-blur-${id}" color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse" x="-500" y="-300" width="2600" height="2500"><feGaussianBlur stdDeviation="${amount}"/></filter>`;
const soft = id => `filter="url(#sk-pickup-blur-${id})"`;
const viewBox = `viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}"`;

// Lettering is drawn as strokes, so it does not depend on an installed font.
const RHYTHM = 'M70 212V47H165C245 47 245 130 165 130H70M172 130L232 212M313 35V212M467 35V212M313 121H467M542 38L626 135L710 38M626 130V212M745 47H908M826 47V212M969 35V212M1127 35V212M969 121H1127M1215 212V42L1306 205L1398 42V212';
const TREBLE = 'M107 345H270M189 345V512M333 512V345H425C508 345 508 430 425 430H333M432 430L496 512M718 345H574V500H724M574 421H714M872 420H790V345H872C960 345 960 420 872 420C975 420 975 500 872 500H790V420M1032 335V500H1156M1356 345H1212V500H1362M1212 421H1352';

export default function mount(root) {
  root.className = 'sk-pickup-selector relative select-none';
  root.innerHTML = `
    <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" ${viewBox} aria-hidden="true">
      <defs>
        ${blur('4', 4)}${blur('16', 16)}${blur('30', 30)}${blur('60', 60)}
        <linearGradient id="sk-pickup-cast" gradientUnits="userSpaceOnUse" x1="0" y1="1000" x2="0" y2="1640">${stops([[0, '#443a2c', .8], [.16, '#4a4234', .7], [.5, '#55503f', .5], [.75, '#5a5546', .25], [1, '#5c584c', 0]])}</linearGradient>
        <linearGradient id="sk-pickup-washer" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#343f4d'], [.12, '#2a3442'], [.5, '#28323f'], [.72, '#1d2026'], [.9, '#171513'], [1, '#1c1a1a']])}</linearGradient>
      </defs>
      <path class="lettering" d="${RHYTHM}" transform="matrix(0 -.75 .75 0 -210 1140)"/>
      <path class="lettering" d="${TREBLE}" transform="matrix(0 -.75 .75 0 1320 1140)"/>
      <path d="M340 800H1160C1130 1140 1010 1300 930 1640H500C470 1330 370 1150 340 800Z" fill="url(#sk-pickup-cast)" ${soft(60)}/>
      <ellipse cx="735" cy="1000" rx="335" ry="130" fill="#3a3024" opacity=".5" ${soft(30)}/>
      <path data-shadow class="page-shadow" transform="translate(0 70)" ${soft(30)}/>
      <circle cx="${CX}" cy="${CY}" r="518" fill="url(#sk-pickup-washer)"/>
      <path d="M300 370A516 516 0 0 1 1230 370" fill="none" stroke="#5a6776" stroke-width="5" opacity=".7" ${soft(4)}/>
    </svg>

    <div class="nut-shadow absolute"><div class="nut absolute inset-0" style="clip-path:polygon(${knurl})"></div></div>
    <div class="groove absolute rounded-full"></div>
    <div class="rim absolute rounded-full"></div>
    <div class="face absolute rounded-full"></div>
    <div class="lip absolute rounded-full"></div>
    <div class="hole absolute overflow-hidden rounded-full"><div class="ball absolute rounded-full"></div></div>

    <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" ${viewBox} aria-hidden="true">
      <defs>
        <linearGradient id="sk-pickup-shaft" gradientUnits="userSpaceOnUse" x1="0" y1="385" x2="0" y2="797">${stops([[0, '#eef1ea'], [.05, '#fafdf6'], [.23, '#edf1e6'], [.35, '#d9ddcf'], [.47, '#bfbfaf'], [.58, '#b0aa9a'], [.72, '#b6ae9b'], [.87, '#bbaf9b'], [.95, '#ab9a84'], [1, '#97866f']])}</linearGradient>
        <linearGradient id="sk-pickup-tip" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#f6f9f4'], [.06, '#fefffd'], [.24, '#fdfefa'], [.36, '#eef2e8'], [.47, '#dadccd'], [.58, '#c5c1b0'], [.7, '#c9bda9'], [.85, '#cfbfaa'], [.95, '#c6b59c'], [1, '#a5967f']])}</linearGradient>
        <radialGradient id="sk-pickup-round" cx=".5" cy=".42" r=".6">${stops([[.7, '#8f8b7c', 0], [.88, '#8f8b7c', .12], [1, '#7d7869', .36]])}</radialGradient>
        <linearGradient id="sk-pickup-neck" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#8d7a4c'], [.3, '#d9c58c'], [.5, '#c4a463'], [1, '#6a5430']])}</linearGradient>
        <clipPath id="sk-pickup-washer-clip"><circle cx="${CX}" cy="${CY}" r="516"/></clipPath>
        <clipPath id="sk-pickup-lever-clip"><path data-lever/></clipPath>
      </defs>
      <!-- The lever's own shadow on the brass -->
      <g clip-path="url(#sk-pickup-washer-clip)"><path data-shadow class="metal-shadow" transform="translate(0 62)" ${soft(30)}/></g>
      <ellipse class="neck" cy="${CY}" rx="50" ry="74" fill="url(#sk-pickup-neck)"/>
      <path data-lever fill="url(#sk-pickup-shaft)"/>
      <g clip-path="url(#sk-pickup-lever-clip)">
        <path data-lever fill="none" stroke="#8b7a60" stroke-width="10" opacity=".45" ${soft(4)}/>
        <ellipse class="crease" cy="${CY + 3}" fill="none" stroke="#6f6a5c" stroke-width="9" opacity=".28" ${soft(4)}/>
      </g>
      <g class="tip">
        <circle r="207" fill="url(#sk-pickup-tip)"/>
        <!-- Warm light bounced up from the brass -->
        <ellipse cx="-85" cy="105" rx="52" ry="34" fill="#e6cfba" opacity=".7" ${soft(16)}/>
        <ellipse cx="62" cy="118" rx="48" ry="30" fill="#e6cfba" opacity=".6" ${soft(16)}/>
        <circle r="207" fill="url(#sk-pickup-round)"/>
      </g>
    </svg>
    <div class="control absolute inset-0 cursor-pointer touch-none" role="slider" tabindex="0"
      aria-label="Pickup selector" aria-valuemin="0" aria-valuemax="2"></div>`;

  const $ = selector => root.querySelector(selector);
  const [control, tip, crease, neck] = ['.control', '.tip', '.crease', '.neck'].map($);
  const levers = root.querySelectorAll('[data-lever]');
  const shadows = root.querySelectorAll('[data-shadow]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let position = 0; // index into NAMES
  let lean = -1;
  let grab = null; // { x, from, moved }
  let frame = 0;
  let hush = () => {}; // cuts off a throw that is interrupted

  function draw() {
    const d = leverPath(lean);
    for (const el of levers) el.setAttribute('d', d);
    for (const el of shadows) el.setAttribute('d', d);
    const x = n(CX + 525 * lean);
    const { r, rx } = tipSize(lean);
    tip.setAttribute('transform', `translate(${x} ${CY}) scale(${(rx / 207).toFixed(4)} ${(r / 207).toFixed(4)})`);
    crease.setAttribute('cx', x);
    crease.setAttribute('rx', n(rx));
    crease.setAttribute('ry', n(r));
    neck.setAttribute('cx', n(CX + 24 * lean));
    root.style.setProperty('--lean', lean.toFixed(3)); // moves the glint on the pivot ball
  }

  function select(next) {
    next = clamp(next, 0, 2);
    position = next;
    control.setAttribute('aria-valuenow', String(next));
    control.setAttribute('aria-valuetext', NAMES[next]);
    const from = lean, to = next - 1, distance = Math.abs(to - from);
    cancelAnimationFrame(frame);
    hush();
    if (distance < .001) { lean = to; draw(); return; }
    if (calm.matches) {
      hush = playThrow({ to, slips: distance > .5 ? [.004] : [], passAt: null, landAt: .03, force: throwForce(distance) });
      lean = to;
      draw();
      return;
    }
    const ms = distance > 1.2 ? TWO_STEP_MS : Math.max(70, SNAP_MS * distance);
    hush = playThrow(throwSound(from, to, ms));
    const start = performance.now();
    const step = now => {
      const part = clamp((now - start) / ms, 0, 1);
      lean = from + (to - from) * snap(part);
      if (part === 1) lean = to;
      draw();
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  control.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    control.setPointerCapture(event.pointerId);
    grab = { x: event.clientX, from: lean, moved: false, time: event.timeStamp };
    playTouch();
  });
  control.addEventListener('pointermove', event => {
    if (!grab) return;
    const dx = event.clientX - grab.x;
    if (!grab.moved && Math.abs(dx) < 4) return;
    grab.moved = true;
    cancelAnimationFrame(frame);
    const before = lean;
    lean = clamp(grab.from + dx * VIEW.w / root.offsetWidth / 525, -1, 1);
    draw();
    // By hand, each shoulder gives way as it is crossed, and running into an end sounds as hard as it was pushed.
    if (SHOULDERS.some(at => (before - at) * (lean - at) < 0)) playSlip(lean);
    if (Math.abs(lean) === 1 && Math.abs(before) < 1) {
      const speed = Math.abs(lean - before) / Math.max(1, event.timeStamp - grab.time); // positions per ms
      playThrow({ to: lean, slips: [], passAt: null, landAt: .001, force: clamp(speed * 60, .25, 1) });
    }
    grab.time = event.timeStamp;
  });
  control.addEventListener('pointerup', event => {
    if (!grab) return;
    const { moved } = grab;
    grab = null;
    if (moved) { select(Math.round(lean) + 1); return; }
    // A click sends the lever to that side. Clicking where it already is moves it on by one.
    const box = root.getBoundingClientRect();
    const at = (event.clientX - box.left) / box.width;
    const zone = at < .4 ? 0 : at > .6 ? 2 : 1;
    select(zone !== position ? zone : position === 2 ? 1 : position + 1);
  });
  control.addEventListener('pointercancel', () => {
    if (!grab) return;
    grab = null;
    select(Math.round(lean) + 1);
  });
  control.addEventListener('keydown', event => {
    const next = { ArrowLeft: position - 1, ArrowDown: position - 1, ArrowRight: position + 1, ArrowUp: position + 1, Home: 0, End: 2 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (clamp(next, 0, 2) !== position) select(next);
  });

  select(0);
  warmUp();
  return () => { cancelAnimationFrame(frame); hush(); };
}
