import './style.css';
import { hardware } from './hardware.js';
import { BOX, COLOURS, EXPRESSIONS, FACE, HOME, RADIUS, createScreen, project, resetDots } from './screen.js';
import { playGrip, playNotch, playPhrase, playPip, playPress, playRelay, playRelease, playTap, warmUp } from './sound.js';

// Seconds into the .control-mark and .mark transitions, whose curve is steep at first
const DOWN_AT = .012;                         // three quarters pressed, of 60ms
const UP_AT = .04;                            // three quarters back, of 200ms
const NOTCH = { dropAt: .04, seatAt: .067 };  // the dial falls into its notch, then reaches its mark
const SHORTEST = 60; // ms between a press and its release, however quick the tap
const PIPS = 10;     // edge touches that are heard, each quieter, so a loose smiley does not nag

const VIEW = { x: 78, y: 30, w: 294, h: 575 };
const percent = (x, y) => `${((x - VIEW.x) / VIEW.w * 100).toFixed(2)}% ${((y - VIEW.y) / VIEW.h * 100).toFixed(2)}%`;

export default function mount(root) {
  root.className = 'sk-smiley-display relative select-none';
  root.innerHTML = `
    ${hardware}
    <canvas class="pointer-events-none absolute" aria-hidden="true"
      style="left:${(BOX.x - VIEW.x) / VIEW.w * 100}%;top:${(BOX.y - VIEW.y) / VIEW.h * 100}%;width:${BOX.w / VIEW.w * 100}%;height:${BOX.h / VIEW.h * 100}%"></canvas>
    <button type="button" class="screen absolute inset-0 size-full cursor-pointer" style="clip-path:polygon(${FACE.map(p => percent(...p)).join(',')})"></button>
    <button type="button" aria-pressed="false" aria-label="Let the smiley bounce around" class="bounce control-button absolute cursor-pointer"></button>
    <button type="button" class="dial control-button absolute cursor-pointer"></button>
    <button type="button" role="switch" aria-checked="true" aria-label="Display power" class="power absolute size-11 cursor-pointer rounded-full"></button>
    <svg class="focus pointer-events-none absolute inset-0 size-full overflow-visible" viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" aria-hidden="true">
      <path class="screen-ring" d="M${FACE.map(p => p.join(' ')).join('L')}Z"/><ellipse class="bounce-ring" cx="344.5" cy="230.5" rx="11" ry="17"/><ellipse class="dial-ring" cx="344.5" cy="267.8" rx="11" ry="17"/><ellipse class="power-ring" cx="345.7" cy="332" rx="7.5" ry="8.5"/>
    </svg>`;

  const screenButton = root.querySelector('.screen');
  const bounceButton = root.querySelector('.bounce');
  const dialButton = root.querySelector('.dial');
  const powerButton = root.querySelector('.power');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  resetDots();
  const draw = createScreen(root.querySelector('canvas'));

  let expression = 0;
  let power = true;
  let open = 1; // eyelids
  const gaze = { x: 0, y: 0 };
  const look = { x: 0, y: 0 }; // where the eyes are heading
  const centre = { ...HOME };
  const speed = { u: .23, v: -.17 }; // face widths and heights per second
  let loose = false;
  let touches = 0; // edges touched since it was let loose
  let notch = 0; // counts up without wrapping, so the dial always turns forwards
  const colour = { dot: [...COLOURS[0].dot], wash: [...COLOURS[0].wash] };
  let frame = 0;
  let last = 0;

  const panOf = ({ u }) => (u - .5) * .3;

  // Moves the smiley. Returns true while it still has somewhere to go.
  function travel(elapsed) {
    if (loose && power && !calm.matches) {
      for (const axis of ['u', 'v']) {
        const [lo, hi] = [RADIUS[axis] + .006, 1 - RADIUS[axis] - .006];
        centre[axis] += speed[axis] * elapsed / 1000;
        const before = speed[axis];
        if (centre[axis] < lo) speed[axis] = Math.abs(before);
        if (centre[axis] > hi) speed[axis] = -Math.abs(before);
        if (speed[axis] !== before && touches < PIPS) playPip(axis === 'u', 1 - touches++ / PIPS, panOf(centre));
      }
      look.x = Math.sign(speed.u) * .09; // watch where it is going
      look.y = Math.sign(speed.v) * .07;
      return true;
    }
    if (loose && !power) return false;
    const goal = loose ? { u: .5, v: .5 } : HOME; // with reduced motion, it moves to the middle instead
    const ease = 1 - Math.exp(-elapsed / 140);
    centre.u += (goal.u - centre.u) * ease;
    centre.v += (goal.v - centre.v) * ease;
    if (Math.hypot(goal.u - centre.u, goal.v - centre.v) > .002) return true;
    Object.assign(centre, goal);
    return false;
  }

  function blendColour(elapsed) {
    const goal = COLOURS[notch % COLOURS.length];
    const ease = 1 - Math.exp(-elapsed / 70);
    let distance = 0;
    for (const part of ['dot', 'wash']) {
      colour[part] = colour[part].map((value, i) => {
        const gap = goal[part][i] - value;
        distance = Math.max(distance, Math.abs(gap));
        return Math.abs(gap) < 1 ? goal[part][i] : value + gap * ease;
      });
    }
    return distance >= 1;
  }

  function tick(now) {
    const elapsed = calm.matches ? 1000 : Math.min(Math.max(now - last, 0), 50);
    last = now;
    const ease = 1 - Math.exp(-elapsed / 90);
    gaze.x += (look.x - gaze.x) * ease;
    gaze.y += (look.y - gaze.y) * ease;
    const moving = Math.hypot(look.x - gaze.x, look.y - gaze.y) > .002;
    const travelling = travel(elapsed);
    const blending = blendColour(elapsed);
    const isDark = (x, y) => EXPRESSIONS[expression].dark(x, y, gaze, open);
    const changing = draw({ isDark, centre, colour, power, moving: travelling, elapsed });
    frame = moving || travelling || blending || changing ? requestAnimationFrame(tick) : 0; // idle when nothing changes
  }
  const wake = () => {
    if (frame) return;
    last = performance.now() - 16;
    frame = requestAnimationFrame(tick);
  };

  let blinkTimer = 0;
  function scheduleBlink() {
    blinkTimer = setTimeout(() => {
      if (!calm.matches) { open = 0; wake(); }
      blinkTimer = setTimeout(() => { open = 1; wake(); scheduleBlink(); }, 130);
    }, 2600 + Math.random() * 3200);
  }

  function onPointerMove(event) {
    if (calm.matches || loose || event.pointerType === 'touch') return;
    const box = root.getBoundingClientRect();
    const [x, y] = project(centre.u, centre.v);
    const dx = event.clientX - (box.left + box.width * (x - VIEW.x) / VIEW.w);
    const dy = event.clientY - (box.top + box.height * (y - VIEW.y) / VIEW.h);
    const reach = Math.min(1, Math.hypot(dx, dy) / 160) / (Math.hypot(dx, dy) || 1);
    look.x = dx * reach * .1;
    look.y = dy * reach * .1;
    wake();
  }

  const describe = () => {
    screenButton.setAttribute('aria-label', `Smiley, ${EXPRESSIONS[expression].name}. Change expression`);
    dialButton.setAttribute('aria-label', `LED colour, ${COLOURS[notch % COLOURS.length].name}. Turn to change`);
    for (const button of [screenButton, bounceButton, dialButton]) button.disabled = !power;
  };

  // Pressing and letting go sound here; what a press switches sounds in the click handlers below.
  let held = null; // { button, unlocks, time } while something is pressed
  let hushPhrase = () => {};
  const releases = new Set(); // timers
  function press(button) {
    held = { button, unlocks: button === bounceButton && loose, time: performance.now() };
    if (button === screenButton) playTap(panOf(centre));
    else if (button === dialButton) playGrip();
    else playPress({ name: button === powerButton ? 'power' : 'bounce', at: DOWN_AT, locks: button === bounceButton && !loose });
  }
  function letGo() {
    if (!held) return;
    const { button, unlocks, time } = held;
    held = null;
    if (button === screenButton || button === dialButton) return;
    const timer = setTimeout(() => {
      releases.delete(timer);
      playRelease({ name: button === powerButton ? 'power' : 'bounce', at: UP_AT, unlocks });
    }, Math.max(0, SHORTEST - (performance.now() - time)));
    releases.add(timer);
  }
  const buttonOf = (event) => event.target.closest('button:enabled');
  root.addEventListener('pointerdown', (event) => {
    const button = event.button === 0 && buttonOf(event);
    if (button) press(button);
  });
  root.addEventListener('keydown', (event) => {
    const button = !event.repeat && !held && buttonOf(event);
    if (!button || (event.key !== ' ' && event.key !== 'Enter')) return;
    press(button);
    if (event.key === 'Enter') letGo(); // Enter acts at once, without holding the button down
  });
  const onKeyUp = (event) => { if (event.key === ' ') letGo(); };

  screenButton.addEventListener('click', () => {
    expression = (expression + 1) % EXPRESSIONS.length;
    hushPhrase();
    hushPhrase = playPhrase(expression);
    describe();
    wake();
  });
  bounceButton.addEventListener('click', () => {
    loose = !loose;
    touches = 0;
    bounceButton.setAttribute('aria-pressed', String(loose));
    if (!loose) look.x = look.y = 0;
    wake();
  });
  dialButton.addEventListener('click', () => {
    notch++;
    playNotch(NOTCH);
    root.style.setProperty('--notch', notch);
    describe();
    wake();
  });
  powerButton.addEventListener('click', () => {
    power = !power;
    playRelay(power);
    if (!power) hushPhrase(); // the buzzer loses its supply too
    powerButton.setAttribute('aria-checked', String(power));
    root.toggleAttribute('data-off', !power);
    describe();
    wake();
  });

  addEventListener('pointermove', onPointerMove);
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', letGo);
  warmUp();
  describe();
  scheduleBlink();
  wake();
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(blinkTimer);
    removeEventListener('pointermove', onPointerMove);
    removeEventListener('pointerup', letGo);
    removeEventListener('pointercancel', letGo);
    removeEventListener('keyup', onKeyUp);
    removeEventListener('blur', letGo);
    releases.forEach(clearTimeout);
    hushPhrase();
  };
}
