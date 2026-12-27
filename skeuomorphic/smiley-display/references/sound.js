import { cluster, play, room, silence, strike, vary, wake } from '../../sfx.js';

// The object: a small gadget with an LED screen, a latching push button, a rotary selector and a tiny
// lamp button on its side, a relay inside, and a piezo buzzer behind the panel.
// The button is matched to recordings of small latching push buttons (centred near 5.5kHz), and the
// dial to a rotary selector (much fuller, centred near 2.5kHz, two hits about 25ms apart).
const hump = (centre, width) => (hz) => Math.exp(-((Math.log2(hz / centre) / width) ** 2));

const button = (seed, size) => [ // size: 1 for the push button, less for a smaller one
  ...cluster({ seed, count: 12, from: 420 / size, to: 1500 / size, level: () => .17 * size, decay: () => 5 }),
  ...cluster({ seed: seed + 1, count: 52, from: 1500, to: 15500, level: (hz) => .55 + hump(10500, .9)(hz), decay: (hz) => 4.5 * (1000 / hz) ** .3 }),
  ...cluster({ seed: seed + 2, count: 14, from: 900, to: 7000, level: () => .1, decay: () => 26 }), // the panel ringing on
];
const CAPS = { bounce: button(201, 1), power: button(211, .8) };
const CATCH = cluster({ seed: 221, count: 36, from: 1800, to: 12000, level: hump(5200, 1.2), decay: () => 1.6 }); // the latch's small steel hook
const DETENT = [
  ...cluster({ seed: 231, count: 16, from: 210, to: 700, level: () => .2, decay: () => 8 }),
  ...cluster({ seed: 232, count: 18, from: 700, to: 1700, level: () => .25, decay: () => 6 }),
  ...cluster({ seed: 233, count: 34, from: 1700, to: 11000, level: (hz) => .55 * hump(6500, 1.7)(hz), decay: () => 2 }),
];
const RELAY = cluster({ seed: 241, count: 26, from: 450, to: 5000, level: hump(1500, 1.4), decay: () => 3 });
const FINGER = [[240, 7, .1], [560, 5, .08]];
const SCREEN = [[310, 9, .1], [540, 8, .1], [910, 6, .07], [1480, 3.5, .04], [2300, 2, .02]]; // a thin flat panel

const finish = (out, rate) => { room(out, rate, .06); return out; };

// A side button going down. `at` is when it reaches the bottom, in seconds. `locks`: the catch hooks in after it.
export function renderPress(rate, { name, at, locks = false }) {
  const out = silence(at + .16, rate);
  const force = vary(1, .12);
  strike(out, rate, { modes: FINGER, contact: 2, level: .12 * force });
  strike(out, rate, { at: at - vary(.005, .2), modes: CATCH, contact: .07, level: .013 * force, grit: .3 });
  strike(out, rate, { at, modes: CAPS[name], contact: .06, level: .034 * force * (name === 'power' ? .7 : 1), grit: .3 });
  if (locks) strike(out, rate, { at: at + vary(.014, .1), modes: CATCH, contact: .09, level: .034 * force, grit: .2 });
  return finish(out, rate);
}

// Its spring pushes it back up. A catch letting go makes this fuller.
export function renderRelease(rate, { name, at, unlocks = false }) {
  const out = silence(at + .14, rate);
  if (unlocks) strike(out, rate, { at: at * .4, modes: CATCH, contact: .1, level: .02, grit: .2 });
  strike(out, rate, { at, modes: CAPS[name], contact: .09, level: vary(unlocks ? .021 : .015, .12), grit: .2 });
  return finish(out, rate);
}

// Finger and thumb on the gold bar of the dial
export function renderGrip(rate) {
  const out = silence(.09, rate);
  strike(out, rate, { modes: [...FINGER, [1900, 2, .03]], contact: vary(1.4, .15), level: .24 });
  return finish(out, rate);
}

// One notch: the sprung ball drops in at `dropAt`, and the dial settles against it at `seatAt`.
export function renderNotch(rate, { dropAt, seatAt }) {
  const out = silence(seatAt + .16, rate);
  strike(out, rate, { at: dropAt, modes: DETENT, contact: .09, level: vary(.085, .1), grit: .08 });
  strike(out, rate, { at: seatAt, modes: DETENT, contact: .16, level: vary(.03, .15) });
  return finish(out, rate);
}

// A fingertip on the screen
export function renderTap(rate) {
  const out = silence(.1, rate);
  strike(out, rate, { modes: SCREEN, contact: vary(1.1, .15), level: .42 });
  return finish(out, rate);
}

// The relay that feeds the LEDs, muffled by the case. Switching off, its spring lets go more gently.
export function renderRelay(rate, { on }) {
  const out = silence(.16, rate);
  const level = on ? 1 : .65;
  strike(out, rate, { at: .018, modes: RELAY, contact: on ? .24 : .32, level: .009 * level });
  strike(out, rate, { at: .018 + vary(.004, .15), modes: RELAY, contact: .22, level: .021 * level });
  return finish(out, rate);
}

// The buzzer: a square wave through a thin brass disc, which is weak below 1kHz and strongest near 4kHz.
const disc = (hz) => .16 + .5 * hump(2600, .4)(hz) + hump(4100, .3)(hz);
function beep(out, rate, { at, length, from, to = from, level }) {
  const start = Math.round(at * rate), count = Math.round(length * rate);
  const partials = [1, 3, 5, 7].map((k) => [k, disc(k * (from + to) / 2) / k]);
  let phase = 0;
  for (let i = 0; i < count && start + i < out.length; i++) {
    const done = i / count;
    phase += 2 * Math.PI * (from + (to - from) * done) / rate;
    const shape = Math.min(1, i / (.002 * rate), (count - i) / (.008 * rate)) * (1 - .5 * done);
    for (const [k, amount] of partials) out[start + i] += Math.sin(k * phase) * amount * shape * level;
  }
}

// One short phrase per expression, in the order of EXPRESSIONS: [start, length, from Hz, to Hz]
const PHRASES = [
  [[0, .055, 1047], [.07, .085, 1568]],                      // smiling: up a fifth
  [[0, .035, 1319], [.055, .035, 1319], [.11, .07, 1760]],   // winking: tap, tap, up
  [[0, .15, 880, 1865]],                                     // surprised: a rising "ooh?"
  [[0, .07, 1319], [.085, .07, 1175], [.17, .11, 1568]],     // in love: a small sigh, then up
];
export function renderPhrase(rate, { expression }) {
  const notes = PHRASES[expression];
  const [lastAt, lastLength] = notes.at(-1);
  const out = silence(lastAt + lastLength + .08, rate);
  for (const [at, length, from, to] of notes) beep(out, rate, { at, length, from, to, level: .085 });
  return finish(out, rate);
}

// The smiley touching an edge of the screen: lower at the top and bottom than at the sides
export function renderPip(rate, { side, level }) {
  const out = silence(.08, rate);
  beep(out, rate, { at: 0, length: .026, from: side ? 1175 : 880, level: .042 * level });
  return finish(out, rate);
}

const SIDE = .1; // the controls are on the device's right side
export const warmUp = wake;
export const playPress = (move) => play((rate) => renderPress(rate, move), { pan: SIDE, sync: .006 });
export const playRelease = (move) => play((rate) => renderRelease(rate, move), { pan: SIDE, sync: .01 });
export const playGrip = () => play(renderGrip, { pan: SIDE });
export const playNotch = (timing) => play((rate) => renderNotch(rate, timing), { pan: SIDE, sync: .03 });
export const playTap = (pan) => play(renderTap, { pan });
export const playRelay = (on) => play((rate) => renderRelay(rate, { on }), { sync: .015 });
export const playPhrase = (expression) => play((rate) => renderPhrase(rate, { expression }));
export const playPip = (side, level, pan) => play((rate) => renderPip(rate, { side, level }), { pan });
