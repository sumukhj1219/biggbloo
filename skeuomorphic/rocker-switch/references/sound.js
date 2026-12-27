import { play, room, scrape, silence, strike, vary, wake } from '../../sfx.js';

// The object: a thick hollow plastic cap on a pivot, over a sprung metal contact, in a housing.
// Modes are [Hz, decay in ms, level].
const HOUSING = [[172, 13, .13], [318, 10, .13], [545, 7, .13]];
const CAP = [[870, 6, .19], [1310, 5, .26], [1940, 4.2, .27], [2680, 3.4, .23], [3720, 2.6, .17], [5150, 1.8, .11], [7300, 1.2, .06]];
const SPRING = [[2280, 5, .26], [3350, 6.5, .3], [4720, 5, .2], [6900, 3, .1]];

const pitched = (modes, by) => modes.map(([hz, decay, level]) => [hz * by, decay, level]);

// A fingertip meeting the cap: soft, so almost no treble, then the pivot taking up its slack.
export function renderPress(rate, strength = 1) {
  const out = silence(.16, rate);
  strike(out, rate, { modes: HOUSING, contact: vary(2.2, .15), level: .34 * strength });
  strike(out, rate, { at: vary(.034, .2), modes: CAP, contact: .9, level: .035 * strength, grit: .1 });
  room(out, rate);
  return out;
}

// One flip, following the drawn motion.
//   snapAt, landAt  seconds; snapAt is null if the cap was already past centre
//   speed           how fast the cap is moving, 0 to 1, at a time in seconds
//   travel          0 to 1, how much of the full throw is left
export function renderFlip(rate, { on, snapAt, landAt, speed, travel }) {
  const out = silence(landAt + .22, rate);
  const pitch = on ? 1 : .93; // on lands a little brighter, off a little deeper
  const force = .35 + .65 * travel;

  scrape(out, rate, { length: landAt, speed, hz: 1500, level: .022 });
  if (snapAt !== null) {
    strike(out, rate, { at: snapAt, modes: pitched(SPRING, pitch), contact: .13, level: .2, grit: .35 });
    strike(out, rate, { at: snapAt + .0008, modes: HOUSING, contact: 1.4, level: .09 });
  }
  // The cap meets its stop and chatters twice, each bounce softer and sooner than the last.
  const bounce = vary(.0135, .12);
  for (const [at, level, contact] of [[0, 1, on ? .3 : .38], [bounce, .2, .5], [bounce * 1.62, .07, .7]]) {
    strike(out, rate, { at: landAt + at, modes: pitched([...HOUSING, ...CAP], pitch), contact, level: .44 * force * level, grit: .22 });
  }
  room(out, rate);
  return out;
}

export const warmUp = wake;
export const playPress = strength => play(rate => renderPress(rate, strength));
// The pressed side is the side that lands, so the sound leans that way.
export const playFlip = flip => play(rate => renderFlip(rate, flip), { pan: flip.on ? .14 : -.14, sync: .2 });
