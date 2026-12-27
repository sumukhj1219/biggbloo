import { play, room, silence, strike, vary, wake } from '../../sfx.js';

// The object: a steel stick with a hard glossy ball, swinging in a gate inside a thin hollow plastic
// case, with a microswitch at mid travel and a relay for the lamp. Modes are [Hz, decay in ms, level].
const CASE = [[285, 12, .08], [520, 13, .12], [830, 10, .13], [1240, 8, .12]];
const STICK = [[1870, 7, .2], [2790, 6, .2], [4150, 5, .16], [6300, 3.5, .1], [9100, 2, .04]];
const BALL = [[2150, 2.5, .2], [3500, 1.8, .15], [5600, 1.1, .08]];
const TICK = [[3100, 2.6, .16], [4600, 2.2, .2], [6700, 1.6, .16], [9600, 1, .08]];

const pitched = (modes, by) => modes.map(([hz, decay, level]) => [hz * by, decay, level]);

function click(out, rate, at) {
  strike(out, rate, { at, modes: TICK, contact: .1, level: .24, grit: .2 });
  strike(out, rate, { at, modes: CASE, contact: .7, level: .07 });
}

// The stick meets the gate and rebounds twice, then the circuit board shifts in its slots.
function land(out, rate, at, on, force) {
  const pitch = on ? 1 : .94;
  const bounce = vary(.012, .12);
  for (const [after, amount, contact] of [[0, 1, .26], [bounce, .24, .42], [bounce * 1.6, .09, .55]]) {
    strike(out, rate, { at: at + after, modes: pitched([...CASE, ...STICK], pitch), contact, level: .6 * force * amount, grit: .15 });
  }
  for (const [after, amount] of [[.034, .05], [.051, .034], [.06, .02]]) {
    strike(out, rate, { at: at + vary(after, .15), modes: pitched(BALL, .8), contact: .35, level: amount * force, grit: .2 });
  }
}

// The relay's arm snaps over, 2ms before its contacts meet. The case muffles it, so there is little treble.
// Switching off, the spring lets go more gently.
function relay(out, rate, at, on) {
  const level = on ? 1 : .65;
  strike(out, rate, { at: at - .002, modes: pitched(TICK, .6), contact: .3, level: .13 * level });
  strike(out, rate, { at, modes: [...CASE, ...pitched(TICK, .7)], contact: .34, level: .24 * level });
}

const finish = (out, rate) => { room(out, rate); return out; };

// A fingernail and fingertip on the glossy ball
export function renderTouch(rate) {
  const out = silence(.12, rate);
  strike(out, rate, { modes: CASE, contact: 1.6, level: .2 });
  strike(out, rate, { at: .001, modes: BALL, contact: .55, level: .11 });
  return finish(out, rate);
}

export function renderClick(rate) {
  const out = silence(.12, rate);
  click(out, rate, 0);
  return finish(out, rate);
}

// One throw, following the drawn motion. Times are in seconds, and null leaves that part out.
//   clickAt  the stick crosses the middle and trips the microswitch
//   landAt   it meets the gate, with a force of 0 to 1
//   lampAt   the lamp switches
export function renderThrow(rate, { on, clickAt, landAt, lampAt, force }) {
  const out = silence(Math.max(clickAt ?? 0, landAt ?? 0, lampAt ?? 0) + .2, rate);
  if (clickAt !== null) click(out, rate, clickAt);
  if (landAt !== null) land(out, rate, landAt, on, force);
  if (lampAt !== null) relay(out, rate, lampAt, on);
  return finish(out, rate);
}

// Sounds come from where the ball is: left when off, near the centre when on.
const panFor = t => -.065 + .095 * t;

export const warmUp = wake;
export const playTouch = t => play(renderTouch, { pan: panFor(t) });
export const playClick = t => play(renderClick, { pan: panFor(t) });
export const playThrow = move => play(rate => renderThrow(rate, move), { pan: panFor(move.on ? 1 : -1), sync: .05 });
