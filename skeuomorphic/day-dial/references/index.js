import './style.css';
import { ICONS } from './icons.js';
import { playGrab, playTurn, warmUp } from './sound.js';

// Units are reference pixels. The knob is centred on CX, CY; angles are degrees clockwise from the top.
const CX = 188.7, CY = 139.3;
const VIEW = { x: 50.7, y: 1, w: 276, h: 217 };
const LIMIT = 135;     // the dial runs from -135 to 135
const TICKS = 100;     // 2.7 degrees each
const START_HOUR = 8;  // 08:00 at one end, 01:00 at the other
const HOURS = 17;
const MAJOR = 27;      // one icon every ten ticks
const MAGNET = 5;      // within this many degrees of an icon, letting go settles on it
const TICK = 2 * LIMIT / TICKS;
const DROP = .5;       // the detent falls in this many degrees before its mark
const KNOB = 74;       // radius that counts as grabbing the knob
const iconAngle = i => (i - 4) * MAJOR;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const n = v => v.toFixed(2);

const ticks = major => Array.from({ length: TICKS + 1 }, (_, i) => i).filter(i => (i % 10 === 0) === major).map(i => {
  const a = (i / TICKS * 2 - 1) * LIMIT * Math.PI / 180, s = Math.sin(a), c = -Math.cos(a);
  return `M${n(CX + 95.8 * s)} ${n(CY + 95.8 * c)}L${n(CX + 101.8 * s)} ${n(CY + 101.8 * c)}`;
}).join('');

const stops = list => list.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('');

export default function mount(root) {
  root.className = 'sk-day-dial relative select-none';
  root.innerHTML = `
    <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" aria-hidden="true">
      <defs>
        <!-- Polished silver: bright sky, hard horizon, light bouncing back up -->
        <linearGradient id="sk-day-dial-silver" gradientUnits="userSpaceOnUse" x1="-4" y1="-15" x2="4" y2="16">
          ${stops([[0, '#ffffff'], [.2, '#e4e6e9'], [.4, '#b4b8bd'], [.52, '#83878d'], [.56, '#a4a8ad'], [.72, '#f4f5f7'], [.86, '#c3c6ca'], [1, '#8f9399']])}
        </linearGradient>
        <filter id="sk-day-dial-lift" x="-40%" y="-40%" width="180%" height="190%" color-interpolation-filters="sRGB">
          <!-- A dark hairline keeps silver visible on the pale page -->
          <feMorphology in="SourceAlpha" operator="dilate" radius=".45" result="grown"/>
          <feFlood flood-color="#4c4f54"/><feComposite in2="grown" operator="in" result="edge"/>
          <feGaussianBlur in="grown" stdDeviation="1.1"/><feOffset dy="1.7" result="soft"/>
          <feFlood flood-color="#1c1f24" flood-opacity=".5"/><feComposite in2="soft" operator="in" result="shadow"/>
          <feMerge><feMergeNode in="shadow"/><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <path class="minor" d="${ticks(false)}"/>
      <path class="major" d="${ticks(true)}"/>
      <text class="time" x="83" y="215.4" text-anchor="middle">08:00</text>
      <text class="time" x="295.3" y="215.4" text-anchor="middle">01:00</text>
      ${ICONS.map(({ at, art }) => `<g class="icon" transform="translate(${at.join(' ')})"><g class="printed">${art}</g><g class="silver">${art}</g></g>`).join('')}
    </svg>

    <div class="cast absolute rounded-full"></div>
    <div class="chamfer absolute rounded-full"></div>
    <div class="face absolute rounded-full"></div>
    <div class="turning absolute rounded-full"><i class="mark absolute"></i></div>
    <div class="control absolute inset-0 touch-none" role="slider" tabindex="0"
      aria-label="Time of day" aria-valuemin="0" aria-valuemax="${TICKS}"></div>`;

  const control = root.querySelector('.control');
  const turning = root.querySelector('.turning');
  const icons = [...root.querySelectorAll('.icon')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let angle = iconAngle(2);
  let drag = null; // { last, raw } while the knob is held
  let press = null; // a click outside the knob
  let frame = 0;
  let seated = Math.round((angle + LIMIT) / TICK); // the tick whose detent holds the knob
  let turn = null; // { marks, start } for a turn that is playing, with the knob moving by itself
  let hush = () => {};
  let lastMark = 0; // when a dragged detent last sounded

  // The detents entered between two angles: [{ i, share }], share being how far along the way.
  // Each must be left before it can sound again, so a trembling hand does not rattle it.
  function detents(from, to) {
    const way = Math.sign(to - from), found = [];
    for (let i = seated + way; way && i >= 0 && i <= TICKS; i += way) {
      const share = (i * TICK - LIMIT - way * DROP - from) / (to - from);
      if (share > 1) break;
      found.push({ i, share: Math.max(0, share) });
    }
    return found;
  }
  const major = i => i % 10 === 0;

  // Stops the knob where it is. Detents it had not reached yet have not sounded.
  function halt() {
    cancelAnimationFrame(frame);
    if (!turn) return;
    const elapsed = (performance.now() - turn.start) / 1000;
    for (const { i, at } of turn.marks) if (at <= elapsed) seated = i;
    if (elapsed < turn.length) hush();
    turn = null;
  }

  function draw() {
    turning.style.rotate = `${n(angle)}deg`;
    const near = clamp(Math.round(angle / MAJOR) + 4, 0, ICONS.length - 1);
    icons.forEach((icon, i) => icon.classList.toggle('lit', i === near));
    const share = (angle + LIMIT) / (2 * LIMIT);
    const minutes = Math.round((START_HOUR + share * HOURS) * 12) * 5;
    const two = v => String(v).padStart(2, '0');
    control.setAttribute('aria-valuenow', String(Math.round(share * TICKS)));
    control.setAttribute('aria-valuetext', `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}, ${ICONS[near].name}`);
  }

  function turnTo(target) {
    target = clamp(target, -LIMIT, LIMIT);
    halt();
    const from = angle;
    const passed = detents(from, target);
    if (calm.matches || Math.abs(target - from) < .05) {
      if (passed.length) {
        seated = passed.at(-1).i;
        playTurn({ marks: [{ at: 0, major: major(seated) }] });
      }
      angle = target;
      draw();
      return;
    }
    const ms = 110 + Math.abs(target - from) * 2.6; // a heavy knob: further takes longer
    // The easing below, solved for time
    const marks = passed.map(({ i, share }) => ({ i, major: major(i), at: (1 - Math.cbrt(1 - share)) * ms / 1000 }));
    const atEnd = Math.abs(target) === LIMIT && marks.length;
    hush = playTurn({ marks, stop: atEnd ? { at: marks.at(-1).at, force: .3 } : null }); // it eases into the stop
    const start = performance.now();
    turn = { marks, start, length: ms / 1000 };
    const step = now => {
      const part = clamp((now - start) / ms, 0, 1);
      angle = from + (target - from) * (1 - (1 - part) ** 3);
      draw();
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  // Pointer position around the knob's centre
  function polar(event) {
    const box = root.getBoundingClientRect(), unit = box.width / VIEW.w;
    const x = event.clientX - box.left - (CX - VIEW.x) * unit;
    const y = event.clientY - box.top - (CY - VIEW.y) * unit;
    return { radius: Math.hypot(x, y) / unit, degrees: Math.atan2(x, -y) * 180 / Math.PI };
  }

  control.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const { radius, degrees } = polar(event);
    if (radius > KNOB) { press = degrees; return; }
    halt();
    playGrab();
    control.setPointerCapture(event.pointerId);
    drag = { last: degrees, raw: angle, time: event.timeStamp };
    root.classList.add('held');
  });
  control.addEventListener('pointermove', event => {
    const { radius, degrees } = polar(event);
    if (!drag) { control.style.cursor = radius > KNOB ? (Math.abs(degrees) <= LIMIT ? 'pointer' : 'default') : 'grab'; return; }
    if (radius < 6) return; // the angle is meaningless this close to the centre
    // Add up changes in angle, so the knob does not jump when grabbed or at the half turn.
    drag.raw += ((degrees - drag.last + 540) % 360) - 180;
    drag.last = degrees;
    const before = angle;
    angle = clamp(drag.raw, -LIMIT, LIMIT);
    sound(before, event.timeStamp);
    drag.raw = clamp(drag.raw, -LIMIT - 40, LIMIT + 40);
    draw();
  });
  // Several detents can pass between two pointer events, so they are spread over the time between them.
  function sound(before, now) {
    const seconds = clamp(now - drag.time, 4, 40) / 1000;
    drag.time = now;
    const passed = detents(before, angle);
    const hit = Math.abs(angle) === LIMIT && Math.abs(before) < LIMIT;
    if (passed.length) seated = passed.at(-1).i;
    if (!passed.length && !hit) return;
    playTurn({
      marks: passed.map(({ i, share }) => ({ major: major(i), at: share * seconds })),
      stop: hit ? { at: seconds, force: clamp(Math.abs(angle - before) / seconds / 500, .2, 1) } : null,
      since: (now - lastMark) / 1000,
    });
    if (passed.length) lastMark = now;
  }
  const release = () => {
    if (!drag) return;
    drag = null;
    root.classList.remove('held');
    const icon = clamp(Math.round(angle / MAJOR), -4, 4) * MAJOR;
    if (Math.abs(icon - angle) < MAGNET) turnTo(icon);
  };
  control.addEventListener('pointerup', () => {
    // Clicking an icon turns the knob to it
    if (press !== null && Math.abs(press) <= LIMIT) turnTo(clamp(Math.round(press / MAJOR), -4, 4) * MAJOR);
    press = null;
    release();
  });
  control.addEventListener('pointercancel', () => { press = null; release(); });
  control.addEventListener('keydown', event => {
    const at = Math.round(angle / TICK) * TICK;
    const next = {
      ArrowRight: at + TICK, ArrowUp: at + TICK, ArrowLeft: at - TICK, ArrowDown: at - TICK,
      PageUp: (Math.floor(at / MAJOR + .01) + 1) * MAJOR, PageDown: (Math.ceil(at / MAJOR - .01) - 1) * MAJOR,
      Home: -LIMIT, End: LIMIT,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    turnTo(next);
  });

  draw();
  warmUp();
  return () => { cancelAnimationFrame(frame); hush(); };
}
