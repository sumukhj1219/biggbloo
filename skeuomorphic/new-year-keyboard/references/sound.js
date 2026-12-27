import { bank, cluster, mix, play, room, silence, strike, vary, wake } from '../../sfx.js';

// The object: hard keycaps on clicky switches, in a small aluminium box, with a lit display above.
// Matched to recordings of real mechanical keys: nearly all the energy is between 1 and 14kHz, each
// hit is over within about 5ms, and a very faint tail follows.
const hump = (centre, width) => (hz) => Math.exp(-((Math.log2(hz / centre) / width) ** 2));
const short = (at1k) => (hz) => at1k * (1000 / hz) ** .32;

const KEYS = [-.12, -.04, .04, .12].map((pan, i) => ({
  pan,
  // The click bar inside the switch: thin and bright
  click: cluster({ seed: 11 + i, count: 44, from: 1800, to: 14500, level: hump(9000, 1.4), decay: short(2.1) }),
  // The cap meeting the plate: fuller
  clack: [
    ...cluster({ seed: 31 + i, count: 52, from: 950, to: 14500, level: hump(7600, 1.75), decay: short(2.5) }),
    ...cluster({ seed: 51 + i, count: 12, from: 1100, to: 5200, level: () => .055, decay: () => 21 }), // the tail
    [330, 9, .025], [610, 8, .03], // a trace of the box
  ],
  // The stem meeting the top of its housing: smaller and thinner
  tock: cluster({ seed: 71 + i, count: 44, from: 1100, to: 14000, level: hump(6400, 1.7), decay: short(2.4) }),
}));

const TAP = .05; // contact in ms: hard plastic on metal

// A key going down. `clickAt` and `bottomAt` are when the key reaches those depths, in seconds.
export function renderDown(rate, { key, force, clickAt, bottomAt }) {
  const { click, clack } = KEYS[key];
  const out = silence(bottomAt + .16, rate);
  const hard = vary(force, .12); // nobody presses twice with the same strength
  strike(out, rate, { modes: clack, contact: .5, level: .015 * hard }); // fingertip on the cap
  strike(out, rate, { at: clickAt, modes: click, contact: TAP, level: .048 * hard, grit: .5 });
  strike(out, rate, { at: bottomAt - vary(.0042, .2), modes: click, contact: TAP, level: .011 * hard }); // one edge lands first
  strike(out, rate, { at: bottomAt, modes: clack, contact: TAP, level: .068 * hard, grit: .5 });
  strike(out, rate, { at: bottomAt + vary(.0075, .2), modes: clack, contact: .1, level: .011 * hard });
  room(out, rate, .05);
  return out;
}

// The spring sends it back: the click bar resets, then the stem meets the top of its housing.
export function renderUp(rate, { key, force, clickAt, topAt }) {
  const { click, tock } = KEYS[key];
  const out = silence(topAt + .12, rate);
  strike(out, rate, { at: clickAt, modes: click, contact: TAP, level: .016 * force, grit: .4 });
  strike(out, rate, { at: topAt, modes: tock, contact: TAP, level: vary(.034, .15) * force, grit: .4 });
  strike(out, rate, { at: topAt + vary(.006, .2), modes: tock, contact: .1, level: .008 * force });
  room(out, rate, .05);
  return out;
}

// The display's driver switching a letter on: only just audible, from inside a metal box
const LETTER = cluster({ seed: 91, count: 30, from: 1800, to: 9000, level: hump(4200, 1.2), decay: short(2.4) });
const letter = bank(6, (rate) => {
  const out = silence(.06, rate);
  strike(out, rate, { modes: LETTER, contact: .08, level: vary(.0075, .15) });
  room(out, rate);
  return out;
});

export function renderGreeting(rate, { count, every }) {
  const out = silence((count + 1) * every + .1, rate);
  for (let n = 1; n <= count; n++) mix(out, rate, letter(rate), n * every, n === count ? 1.5 : 1);
  return out;
}

export const warmUp = wake;
export const playDown = (key, timing) => play((rate) => renderDown(rate, { key, ...timing }), { pan: KEYS[key].pan, sync: .012 });
export const playUp = (key, timing) => play((rate) => renderUp(rate, { key, ...timing }), { pan: KEYS[key].pan, sync: .025 });
export const playGreeting = (timing) => play((rate) => renderGreeting(rate, timing), { sync: .05 });
