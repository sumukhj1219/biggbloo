import { cluster, play, room, silence, strike, vary, wake } from '../../sfx.js';

// The object: satin caps set into a panel, each on a snap dome, with a lamp behind and a relay to
// switch it. Matched to recordings of lit lift buttons: energy is spread evenly from 100Hz to 5.5kHz
// and centred near 2kHz, fuller than a keyboard key because the whole panel answers.
const PANS = [-.14, -.05, .05, .14];
const soften = (from) => (hz) => (hz < from ? 1 : (from / hz) ** 1.1);

const BUTTONS = PANS.map((pan, i) => ({
  pan,
  cap: [
    ...cluster({ seed: 101 + i, count: 14, from: 170, to: 900, level: () => .055, decay: () => 5 }),
    ...cluster({ seed: 121 + i, count: 42, from: 900, to: 11500, level: (hz) => .1 * soften(5000)(hz), decay: (hz) => 2.6 * (1000 / hz) ** .3 }),
    ...cluster({ seed: 141 + i, count: 14, from: 300, to: 4200, level: () => .022, decay: () => 34 }), // the panel ringing on
  ],
  // The dome under it: smaller, so thinner
  dome: cluster({ seed: 161 + i, count: 36, from: 900, to: 11500, level: (hz) => .1 * soften(5500)(hz), decay: () => 1.7 }),
}));
const RELAY = cluster({ seed: 181, count: 26, from: 500, to: 5200, level: soften(1800), decay: () => 2.8 });

// The cap going down. `at` is when it reaches the bottom, in seconds.
export function renderPress(rate, { button, at }) {
  const { cap, dome } = BUTTONS[button];
  const out = silence(at + .2, rate);
  const force = vary(1, .12);
  strike(out, rate, { modes: [[240, 7, .1], [560, 5, .08]], contact: 1.8, level: .16 * force }); // fingertip
  strike(out, rate, { at: at - vary(.006, .2), modes: dome, contact: .07, level: .19 * force, grit: .1 });
  strike(out, rate, { at, modes: cap, contact: .09, level: .46 * force, grit: .06 });
  strike(out, rate, { at: at + vary(.0085, .2), modes: cap, contact: .16, level: .05 * force });
  room(out, rate, .07);
  return out;
}

// The dome pushes it back up against its rim
export function renderRelease(rate, { button, at }) {
  const { cap, dome } = BUTTONS[button];
  const out = silence(at + .16, rate);
  strike(out, rate, { at: at * .45, modes: dome, contact: .07, level: .1, grit: .1 });
  strike(out, rate, { at, modes: cap, contact: .12, level: vary(.22, .12), grit: .05 });
  room(out, rate, .07);
  return out;
}

// One lamp goes out and the next comes on: a relay behind the panel, so the treble is muffled
export function renderRelay(rate) {
  const out = silence(.12, rate);
  strike(out, rate, { modes: RELAY, contact: .22, level: .007 });
  strike(out, rate, { at: vary(.0045, .15), modes: RELAY, contact: .2, level: vary(.015, .1) });
  room(out, rate, .07);
  return out;
}

export const warmUp = wake;
export const playPress = (button, at) => play((rate) => renderPress(rate, { button, at }), { pan: PANS[button], sync: .008 });
export const playRelease = (button, at) => play((rate) => renderRelease(rate, { button, at }), { pan: PANS[button], sync: .015 });
export const playRelay = (button) => play(renderRelay, { pan: PANS[button] });
