import { bank, mix, play, room, silence, strike, vary, wake } from '../../sfx.js';

// The object: a heavy solid steel knob on a greased shaft. A sprung steel ball drops into a fine
// notch at every tick and a deep one at every icon, and a pin stops it at both ends.
// Modes are [Hz, decay in ms, level].
const FINE = [[430, 5, .05], [2650, 2.8, .13], [4300, 2.2, .18], [6900, 1.5, .12], [10400, .9, .05]];
const DEEP = [[255, 10, .11], [610, 9, .15], [1170, 7.5, .18], [1930, 6.5, .17], [3150, 4.5, .13], [5100, 2.8, .08]];
const STOP = [[205, 15, .13], [470, 17, .14], [1120, 22, .15], [2260, 24, .12], [3890, 17, .09], [6200, 10, .05]];

const CLOSEST = .005; // seconds; ticks nearer than this blur together, so extra ones are dropped

const single = (length, build) => rate => {
  const out = silence(length, rate);
  build(out, rate);
  room(out, rate);
  return out;
};

const tick = bank(8, single(.075, (out, rate) => {
  strike(out, rate, { modes: FINE, contact: .13, level: vary(.3, .12), grit: .12 });
}));
const tock = bank(5, single(.13, (out, rate) => {
  strike(out, rate, { modes: DEEP, contact: .32, level: vary(.66, .08), grit: .08 });
  strike(out, rate, { at: vary(.0045, .15), modes: FINE, contact: .15, level: .15 }); // the ball seats itself
}));
const stop = bank(3, single(.24, (out, rate) => {
  strike(out, rate, { modes: STOP, contact: .24, level: .74, grit: .1 });
  strike(out, rate, { at: vary(.0095, .1), modes: STOP, contact: .4, level: .13 });
}));

// Part or all of a turn. Times are in seconds.
//   marks  the detents it passes: [{ at, major }]
//   stop   { at, force } if it runs into an end, force being 0 to 1
//   since  how long ago the detent before these sounded
export function renderTurn(rate, { marks, stop: end = null, since = 1 }) {
  const out = silence((end?.at ?? marks.at(-1)?.at ?? 0) + .25, rate);
  let before = -since;
  for (const { at, major } of marks) {
    const gap = at - before;
    if (gap < CLOSEST && !major) continue;
    before = at;
    // Turned faster, the ball hits harder; but a stream of ticks must not pile up into a roar.
    const force = .65 + .35 * Math.max(0, 1 - gap / .08);
    const crowding = Math.sqrt(Math.min(1, Math.max(.2, gap / .022)));
    mix(out, rate, (major ? tock : tick)(rate), at, force * (major ? Math.max(.7, crowding) : crowding));
  }
  if (end) mix(out, rate, stop(rate), end.at, end.force);
  return out;
}

// Finger and thumb closing on the steel edge
export const renderGrab = single(.1, (out, rate) => {
  strike(out, rate, { modes: [[255, 9, .1], [610, 7, .1], [1900, 2.5, .05]], contact: vary(1.5, .15), level: .4 });
  strike(out, rate, { at: vary(.017, .3), modes: [[330, 8, .1], [700, 6, .1]], contact: 1.9, level: .23 });
});

export const warmUp = wake;
export const playGrab = () => play(renderGrab);
export const playTurn = turn => play(rate => renderTurn(rate, turn), { sync: .02 });
