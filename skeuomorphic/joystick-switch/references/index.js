import './style.css';
import { caseArt, lampArt, leverArt } from './artwork.js';
import { playClick, playThrow, playTouch, warmUp } from './sound.js';

// The lever is drawn from one number: throw. -1 = left (off), 1 = up (on).
// Each entry is [off, halfway, on], measured from the reference.
const POSE = {
  ballX: [250, 437, 666], ballY: [383, 112, 14], ballSize: [1, .985, .953],
  footX: [452, 540, 615], footY: [453, 365, 306],
  discX: [533, 535, 536], discY: [406, 415, 428], discA: [198, 194, 190], discB: [150, 145, 136], discTurn: [-30, -24, -17],
};
const THROW_MS = 118;  // full travel; the reference covers it in three video frames
const LAMP_LAG = 200;  // the lamp switches this long after the lever starts to move
const UNITS = 1250;    // viewBox width
const KICK = 950;      // how fast a throw shoves the floating case, in units per second

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pose = ([off, level, on], t) => level + (on - off) / 2 * t + ((on + off) / 2 - level) * t * t;
const smooth = v => v * v * (3 - 2 * v);
const n = v => v.toFixed(2);

// The moments of a throw that make a sound, read from the same curve that moves the lever
function throwSound(from, to, ms, switched) {
  const reach = done => { // seconds until this much of the move is complete
    let time = 0;
    while (time < ms && smooth(time / ms) < done) time++;
    return time / 1000;
  };
  const distance = Math.abs(to - from);
  return {
    on: to > 0,
    clickAt: from * to < 0 ? reach(Math.abs(from) / distance) : null,
    landAt: distance > .001 ? reach(.96) : null,
    lampAt: switched ? LAMP_LAG / 1000 : null,
    force: .25 + .75 * Math.min(1, distance / 1.5), // let go near the gate, it lands softly
  };
}

export default function mount(root) {
  root.className = 'sk-joystick-switch relative select-none';
  root.innerHTML = `
    <div class="ground absolute"></div>
    <div class="float absolute inset-0">
      ${caseArt}${lampArt}${leverArt}
      <button type="button" role="switch" aria-checked="false" aria-label="Lamp"
        class="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"></button>
    </div>`;

  const $ = selector => root.querySelector(selector);
  const button = $('button');
  const [float, ground, ball, stick, foot, lever] = ['.float', '.ground', '.ball', '.stick', '.foot', '.lever'].map($);
  const rods = root.querySelectorAll('[data-rod]');
  const discs = root.querySelectorAll('.disc ellipse');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Two fading copies of the ball either side of it stand in for motion blur.
  const ghosts = [-1, 1].map(side => {
    const copy = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    copy.setAttribute('href', '#sk-joystick-ball');
    lever.insertBefore(copy, ball);
    return { side, copy };
  });

  let on = false;
  let t = -1;
  let speed = 0; // change in t over the last frame
  let move = null; // { from, to, start, ms }
  let dragged = false; // the pointer moved the lever, so ignore the click that follows
  let grab = null; // { x, y, from, moved }
  const bob = { y: 0, v: 0 };
  let last = 0;
  let frame = 0;
  let lampTimer = 0;
  let hush = () => {}; // cuts off a throw that is interrupted

  const at = v => ({ x: pose(POSE.ballX, v), y: pose(POSE.ballY, v), size: pose(POSE.ballSize, v) });
  const place = ({ x, y, size }) => `translate(${n(x)} ${n(y)}) scale(${size.toFixed(4)})`;

  function draw() {
    const { x, y, size } = at(t);
    const footX = pose(POSE.footX, t), footY = pose(POSE.footY, t);
    const mix = (t + 1) / 2;
    ball.setAttribute('transform', place({ x, y, size }));
    for (const { side, copy } of ghosts) {
      copy.setAttribute('transform', place(at(clamp(t + side * speed * .45, -1, 1))));
      copy.style.opacity = n(Math.min(.4, Math.abs(speed) * 1.4));
    }
    const length = Math.hypot(x - footX, y - footY);
    stick.setAttribute('transform', `translate(${n(footX)} ${n(footY)}) rotate(${n(Math.atan2(x - footX, footY - y) * 180 / Math.PI)})`);
    // Slightly wider at the ball, which is nearer the camera; rounded at the foot, where it enters the disc
    const rod = `M-41 0C-40 22 40 22 41 0L43 ${n(-length)}H-43Z`;
    for (const el of rods) el.setAttribute('d', rod);
    for (const el of discs) {
      const cx = pose(POSE.discX, t), cy = pose(POSE.discY, t);
      el.setAttribute('cx', n(cx));
      el.setAttribute('cy', n(cy));
      el.setAttribute('rx', n(pose(POSE.discA, t)));
      el.setAttribute('ry', n(pose(POSE.discB, t)));
      el.setAttribute('transform', `rotate(${n(pose(POSE.discTurn, t))} ${n(cx)} ${n(cy)})`);
    }
    foot.style.opacity = n(1 - mix * .75);
    root.style.setProperty('--up', mix.toFixed(3));
  }

  function setLamp(value, lag) {
    clearTimeout(lampTimer);
    lampTimer = setTimeout(() => root.toggleAttribute('data-lit', value), lag);
  }

  function settle(value, ms = THROW_MS) {
    const changed = value !== on;
    on = value;
    button.setAttribute('aria-checked', String(on));
    const to = on ? 1 : -1;
    if (changed) {
      setLamp(on, calm.matches ? 0 : LAMP_LAG);
      bob.v += (on ? 1 : -1) * KICK; // throwing the lever up pushes the case down, and back
    }
    ms = Math.max(40, ms * Math.abs(to - t) / 2);
    const sound = throwSound(t, to, ms, changed);
    hush();
    if (calm.matches) {
      hush = playThrow({ ...sound, clickAt: sound.clickAt && .004, landAt: sound.landAt && .03, lampAt: sound.lampAt && .06 });
      t = to;
      speed = 0;
      move = null;
      draw();
      return;
    }
    hush = playThrow(sound);
    move = { from: t, to, start: performance.now(), ms };
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const elapsed = Math.min(40, now - last);
    last = now;
    if (move) {
      const part = clamp((now - move.start) / move.ms, 0, 1);
      const next = move.from + (move.to - move.from) * smooth(part);
      speed = part < 1 ? next - t : 0;
      t = next;
      if (part === 1) move = null;
      draw();
    }
    if (calm.matches) { float.style.transform = ground.style.transform = ''; return; }
    // A soft spring for the shove, on top of a slow hover
    for (let left = elapsed / 1000; left > 0; left -= .004) {
      const step = Math.min(left, .004);
      bob.v += (-70 * bob.y - 7 * bob.v) * step;
      bob.y += bob.v * step;
    }
    const s = now / 1000;
    const x = Math.sin(s * 1.1) * 5;
    const y = Math.sin(s * 1.7) * 13 + Math.sin(s * 2.9) * 5 + bob.y;
    float.style.transform = `translate3d(${n(x / UNITS * 100)}%, ${n(y / 1350 * 100)}%, 0) rotate(${n(Math.sin(s * 1.3) * .35 + bob.y * .008)}deg)`;
    ground.style.transform = `scale(${(1 - y * .0009).toFixed(4)})`; // higher case, wider shadow
  }

  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    dragged = false;
    grab = { x: event.clientX, y: event.clientY, from: t, moved: false, time: event.timeStamp };
    playTouch(t);
  });
  button.addEventListener('pointermove', event => {
    if (!grab) return;
    const dx = event.clientX - grab.x, dy = event.clientY - grab.y;
    if (!grab.moved && Math.hypot(dx, dy) < 4) return;
    grab.moved = true;
    // Travel along the line between the two rest positions, which is what the ball follows
    const scale = UNITS / root.offsetWidth;
    const ax = POSE.ballX[2] - POSE.ballX[0], ay = POSE.ballY[2] - POSE.ballY[0];
    move = null;
    speed = 0;
    const before = t;
    t = clamp(grab.from + 2 * scale * (dx * ax + dy * ay) / (ax * ax + ay * ay), -1, 1);
    draw();
    // By hand, the microswitch trips in the middle, and running into the gate sounds as hard as it was pushed.
    if (before * t < 0) playClick(t);
    if (Math.abs(t) === 1 && Math.abs(before) < 1) {
      const pace = Math.abs(t - before) / Math.max(1, event.timeStamp - grab.time); // change in t per ms
      playThrow({ on: t > 0, clickAt: null, landAt: .001, lampAt: null, force: clamp(pace * 45, .2, 1) });
    }
    grab.time = event.timeStamp;
  });
  const release = () => {
    if (!grab) return;
    dragged = grab.moved;
    grab = null;
    if (dragged) settle(t > 0);
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('click', event => {
    if (dragged && event.detail) { dragged = false; return; } // the drag already settled it
    dragged = false;
    settle(!on);
  });
  button.addEventListener('keydown', event => {
    const value = { ArrowUp: true, ArrowRight: true, ArrowLeft: false, ArrowDown: false }[event.key];
    if (value === undefined) return;
    event.preventDefault();
    if (value !== on) settle(value);
  });

  draw();
  warmUp();
  frame = requestAnimationFrame(now => { last = now; tick(now); });
  return () => { cancelAnimationFrame(frame); clearTimeout(lampTimer); hush(); };
}
