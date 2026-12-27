import { play, room, scrape, silence, strike, vary, wake } from '../../sfx.js';

// The object: a steel lever in a brass bushing, pushing sprung metal leaves aside, mounted in a
// wooden body. Modes are [Hz, decay in ms, level].
const WOOD = [[148, 14, .08], [236, 12, .1], [410, 9, .11], [690, 6, .09]];
const LEVER = [[1080, 6, .2], [1690, 5.5, .25], [2930, 5, .23], [4480, 3.6, .16], [7100, 2.2, .07]];
const LEAF = [[1480, 13, .08], [2350, 17, .13], [3870, 13, .14], [5610, 9, .1], [8200, 5, .05]];

const pitched = (modes, by) => modes.map(([hz, decay, level]) => [hz * by, decay, level]);

// The lever tip slips off the shoulder of a leaf, which springs back
function slip(out, rate, at, level) {
  strike(out, rate, { at, modes: LEAF, contact: .16, level: .34 * level, grit: .22 });
  strike(out, rate, { at, modes: WOOD, contact: 1.2, level: .12 * level });
}

// The lever comes to rest. At an end it hits the bushing. In the middle nothing stops it:
// it drops between the two leaves, which close one after the other, so it is lighter.
function land(out, rate, at, to, level) {
  if (to === 0) {
    strike(out, rate, { at, modes: pitched(LEAF, 1.06), contact: .2, level: .46 * level, grit: .16 });
    strike(out, rate, { at, modes: WOOD, contact: .8, level: .24 * level });
    strike(out, rate, { at: at + vary(.0065, .15), modes: pitched(LEAF, .95), contact: .2, level: .28 * level, grit: .16 });
    return;
  }
  const pitch = to < 0 ? .95 : 1; // rhythm a little deeper, treble a little brighter
  const bounce = vary(.0105, .12);
  for (const [after, amount, contact] of [[0, 1, .24], [bounce, .22, .4], [bounce * 1.6, .08, .5]]) {
    strike(out, rate, { at: at + after, modes: pitched([...WOOD, ...LEVER], pitch), contact, level: .54 * level * amount, grit: .16 });
  }
  strike(out, rate, { at: at + .001, modes: pitched(LEAF, pitch), contact: .2, level: .3 * level }); // the leaf rings on
}

// A fingertip on the ivory cap
export function renderTouch(rate) {
  const out = silence(.12, rate);
  strike(out, rate, { modes: [...WOOD, [1250, 3, .08]], contact: vary(1.7, .15), level: .28 });
  room(out, rate);
  return out;
}

export function renderSlip(rate) {
  const out = silence(.16, rate);
  slip(out, rate, 0, .8);
  room(out, rate);
  return out;
}

// One throw, following the drawn motion. Times are in seconds.
//   slips   when the lever crosses each shoulder between two positions
//   passAt  when it runs through the middle without stopping, or null
//   landAt  when it reaches `to` (-1, 0 or 1)
//   force   0 to 1
export function renderThrow(rate, { slips, passAt, landAt, to, force }) {
  const out = silence(landAt + .24, rate);
  scrape(out, rate, { length: landAt, speed: s => .2 + .6 * s / landAt, hz: 2300, level: .018 * force });
  for (const at of slips) slip(out, rate, at, 1);
  if (passAt !== null) land(out, rate, passAt, 0, .4);
  land(out, rate, landAt, to, force);
  room(out, rate);
  return out;
}

export const warmUp = wake;
export const playTouch = () => play(renderTouch);
export const playSlip = lean => play(renderSlip, { pan: lean * .14 });
export const playThrow = move => play(rate => renderThrow(rate, move), { pan: move.to * .14, sync: .05 });
