import './style.css';
import { KEYS, VIEW, artwork } from './artwork.js';
import { DIGITS, GREETING } from './glyphs.js';
import { beside, curve, path } from './shapes.js';
import { playDown, playGreeting, playUp, warmUp } from './sound.js';

const YEAR = KEYS.map(({ digit }) => digit).join(''); // typing this brings the greeting

// Timing measured from the reference, in milliseconds
const PRESS_EVERY = 620;
const TYPE_AT = 60;        // the digit appears when the key bottoms out
const KEY_HOLD = 80;       // shortest time a key stays down
const DOWN_TIME = 24;     // time constants of the key's movement
const UP_TIME = 42;
const DIP_HOLD = 240;      // shortest time the whole device stays down
const CURSOR_AFTER = 290;  // the cursor returns as the device rises
const CURSOR_BLINK = 430;
const GREET_AFTER = 580;
const LETTER_EVERY = 75;

// How far things move, in viewBox units
const KEY_TRAVEL = [-6, 13.5]; // along the base's depth
const DIP = [-3.2, 8];
const DISPLAY_DIP = [-1, 8];

// The cord, as points it passes through. `sway` is how freely each point swings.
const CORD = {
  top: { points: [[94, 190, 0], [94, 172, .1], [102, 154, .5], [120, 138.5, .8], [148, 129, 1], [178, 127.5, 1], [214, 131, .9], [277, 139, .6], [345, 143, .3], [406, 140, 0]], dip: 1 },
  loop: { points: [[26, 423, 0], [50, 442, .3], [98, 459, .8], [162, 466, 1.1], [217, 463.5, 1.1], [277, 450, .9], [314, 428, .6], [334, 407, .3], [341, 385, 0]], dip: 1 },
  back: { points: [[284, 262, 0], [303, 278, .3], [322, 289, .5], [345, 310, .2]], dip: 1 },
};

// Seconds until a key has covered `share` of its way, so that sounds match the movement below
const reach = (share, time) => -Math.log(1 - share) * time / 1000;
const DOWN = { clickAt: reach(.5, DOWN_TIME), bottomAt: reach(.76, DOWN_TIME) }; // the last quarter is too slow to look like movement
const UP = { clickAt: reach(.35, UP_TIME), topAt: reach(.72, UP_TIME) };
const DEMO_FORCE = .7; // the demo types more gently than a person

export default function mount(root) {
  root.className = 'sk-new-year-keyboard relative w-(--size) aspect-[400/362] touch-manipulation select-none';
  root.innerHTML = `
    <svg viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" class="absolute inset-0 size-full overflow-visible" aria-hidden="true">${artwork}</svg>
    ${KEYS.map(({ digit }, i) => `<button type="button" aria-label="${digit}" data-key="${i}" class="key-button absolute cursor-pointer"></button>`).join('')}
    <p class="sr-only" role="status"></p>`;

  const $ = (selector) => root.querySelector(selector);
  const buttons = [...root.querySelectorAll('.key-button')];
  const caps = [...root.querySelectorAll('.key')];
  const shades = [...root.querySelectorAll('.sunk')];
  const cells = [...root.querySelectorAll('.digit')];
  const letters = [...root.querySelectorAll('.letter')];
  const device = [$('.part-base'), $('.focus')];
  const displayPart = $('.part-display');
  const ribbon = $('.part-ribbon');
  const cursor = $('.cursor');
  const status = $('[role="status"]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // --- Display -------------------------------------------------------------
  let typed = '';
  let blink = 0;
  const waiting = new Set(); // timers for the demo and the greeting; a key press by the user cancels them
  const always = new Set();  // timers that finish a press in progress
  const later = (group, delay, action) => {
    const id = setTimeout(() => { group.delete(id); action(); }, delay);
    group.add(id);
  };
  const cancel = (group) => { group.forEach(clearTimeout); group.clear(); };

  const showLetters = (count) => letters.forEach((letter, i) => letter.classList.toggle('on', i < count));

  function showDigits() {
    cells.forEach((cell, i) => { cell.innerHTML = DIGITS[typed[i]] ?? ''; });
    cursor.setAttribute('transform', `translate(${typed ? typed.length * 59 - 14.5 : -4} 0)`);
  }

  function stopCursor() {
    clearInterval(blink);
    cursor.classList.remove('on');
  }

  function startCursor() {
    stopCursor();
    cursor.classList.add('on');
    if (!calm.matches) blink = setInterval(() => cursor.classList.toggle('on'), CURSOR_BLINK);
  }

  let hushGreeting = () => {};

  function greet() {
    stopCursor();
    typed = '';
    showDigits();
    status.textContent = `${GREETING} (smiling face)`;
    if (calm.matches) return showLetters(letters.length);
    hushGreeting = playGreeting({ count: letters.length, every: LETTER_EVERY / 1000 });
    for (let n = 1; n <= letters.length; n++) later(waiting, n * LETTER_EVERY, () => showLetters(n));
  }

  function type(digit) {
    if (typed.length === cells.length) typed = '';
    typed += digit;
    showLetters(0);
    showDigits();
    status.textContent = typed;
    if (typed === YEAR) later(waiting, GREET_AFTER, greet);
  }

  // --- Movement ------------------------------------------------------------
  const presses = KEYS.map(() => ({ held: false, until: 0, depth: 0, down: false }));
  let dip = 0;
  let dipUntil = 0;
  let sway = 0;      // the cord follows the device on a loose spring
  let swaySpeed = 0;
  let frame = 0;
  let last = 0;

  const cordParts = Object.entries(CORD).map(([name, { points }]) => {
    const group = $(`[data-cord="${name}"]`);
    return { points, lines: [...group.children] };
  });

  function drawCord() {
    for (const { points, lines } of cordParts) {
      const middle = curve(points.map(([x, y, free]) => {
        // Fixed points travel with the device; free ones trail behind it, except at the far right, which is anchored
        const along = x > 390 ? 0 : dip + (sway - dip) * free * 1.6;
        return [x + DIP[0] * along, y + DIP[1] * along];
      }));
      const whole = path(middle, false);
      const upper = path(beside(middle, -2.1), false);
      const lower = path(beside(middle, 2.1), false);
      [whole, whole, upper, lower, upper, lower].forEach((d, i) => lines[i].setAttribute('d', d));
    }
  }

  const move = (element, [x, y], amount) => {
    element.style.transform = `translate(${(x * amount).toFixed(3)}px, ${(y * amount).toFixed(3)}px)`;
  };

  function draw() {
    presses.forEach(({ depth }, i) => {
      move(caps[i], KEY_TRAVEL, depth);
      shades[i].style.opacity = depth;
    });
    device.forEach((element) => move(element, DIP, dip));
    move(ribbon, [-2, 8], dip);
    move(displayPart, DISPLAY_DIP, dip);
    drawCord();
  }

  // Moves `value` towards `goal`, covering 63% of the distance every `time` milliseconds
  const approach = (value, goal, elapsed, time) => {
    const next = goal + (value - goal) * Math.exp(-elapsed / time);
    return Math.abs(goal - next) < .002 ? goal : next;
  };

  function tick(now) {
    const elapsed = Math.min(now - (last || now - 16), 40);
    last = now;
    let busy = false;
    for (const [i, press] of presses.entries()) {
      const down = press.held || now < press.until;
      if (press.down && !down) playUp(i, { ...UP, force: force() });
      press.down = down;
      press.depth = approach(press.depth, down ? 1 : 0, elapsed, down ? DOWN_TIME : UP_TIME);
      if (press.held) dipUntil = Math.max(dipUntil, now + 60);
      busy ||= down || press.depth > 0;
    }
    const down = now < dipUntil;
    dip = approach(dip, down ? 1 : 0, elapsed, down ? 62 : 80);
    // Small fixed steps keep the spring stable at any frame rate
    for (let left = elapsed; left > 0; left -= 4) {
      const step = Math.min(left, 4) / 1000;
      swaySpeed += ((dip - sway) * 210 - swaySpeed * 7) * step;
      sway += swaySpeed * step;
    }
    if (dip === 0 && Math.abs(sway) < .004 && Math.abs(swaySpeed) < .05) sway = swaySpeed = 0;
    draw();
    busy ||= down || dip > 0 || sway !== 0;
    frame = busy ? requestAnimationFrame(tick) : 0;
    if (!busy) last = 0;
  }

  const force = () => (demo ? DEMO_FORCE : 1);

  function press(i, held = false) {
    playDown(i, { ...DOWN, force: force() });
    stopCursor();
    later(always, TYPE_AT, () => type(String(KEYS[i].digit)));
    later(always, CURSOR_AFTER, () => { if (typed && !letters[0].classList.contains('on')) startCursor(); });
    const now = performance.now();
    Object.assign(presses[i], { held, until: now + KEY_HOLD, down: true });
    if (calm.matches) { if (!held) release(); return; }
    dipUntil = now + DIP_HOLD;
    frame ||= requestAnimationFrame(tick);
  }

  // --- Input ---------------------------------------------------------------
  function userPress(i, held) {
    // Finish a half-typed demo or greeting by starting again
    if (demo || letters[0].classList.contains('on')) { typed = ''; showDigits(); showLetters(0); }
    demo = false;
    cancel(waiting);
    hushGreeting();
    press(i, held);
  }

  function release() {
    presses.forEach((p, i) => {
      p.held = false;
      if (!calm.matches || !p.down) return; // otherwise the movement loop sounds the release
      p.down = false;
      later(always, Math.max(0, p.until - performance.now()), () => playUp(i, { ...UP, force: 1 }));
    });
  }

  buttons.forEach((button, i) => {
    button.addEventListener('pointerdown', (event) => {
      if (event.button === 0) userPress(i, true);
    });
    // Enter, Space and assistive technology click without a pointer
    button.addEventListener('click', (event) => { if (event.detail === 0) userPress(i, false); });
  });

  // The number keys on a real keyboard work too. The two 2s take turns.
  function onKeyDown(event) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const matches = KEYS.flatMap(({ digit }, i) => (String(digit) === event.key ? [i] : []));
    if (matches.length) userPress(matches[typed.length === 2 ? matches.length - 1 : 0], false);
  }

  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('blur', release);
  addEventListener('keydown', onKeyDown);

  // --- Start ---------------------------------------------------------------
  let demo = !calm.matches;
  showDigits();
  draw();
  warmUp();
  if (demo) {
    startCursor();
    KEYS.forEach((_, i) => later(waiting, 900 + i * PRESS_EVERY, () => press(i)));
    later(waiting, 900 + KEYS.length * PRESS_EVERY, () => { demo = false; });
  } else {
    showLetters(letters.length);
  }

  return () => {
    cancel(waiting);
    cancel(always);
    hushGreeting();
    clearInterval(blink);
    cancelAnimationFrame(frame);
    removeEventListener('pointerup', release);
    removeEventListener('pointercancel', release);
    removeEventListener('blur', release);
    removeEventListener('keydown', onKeyDown);
  };
}
