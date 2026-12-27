// Sound kit shared by the components. Sounds are computed, not sampled: an object is a set of
// modes (the frequencies it rings at and how fast each dies), and a hit is a short push on them.
// The render functions add into a Float32Array and need no browser, so they can be tested anywhere.

const TAU = 2 * Math.PI;
const noise = () => Math.random() * 2 - 1;

// A value within ±amount of v, so that no two hits are identical.
export const vary = (v, amount) => v * (1 + noise() * amount);

export const silence = (seconds, rate) => new Float32Array(Math.ceil(seconds * rate));

// One impact at `at` seconds.
//   modes    [frequency in Hz, decay time constant in ms, level]
//   contact  how long the surfaces touch, in ms: under 0.5 is hard and bright, over 2 is soft and dull
//   grit     level of the broadband tick made by the surfaces themselves
export function strike(out, rate, { at = 0, modes, contact, level = 1, grit = 0 }) {
  const start = Math.round(at * rate);
  const length = Math.max(2, Math.round(contact / 1000 * rate));
  const push = Array.from({ length }, (_, i) => Math.sin(Math.PI * (i + .5) / length) ** 2);
  const total = push.reduce((a, b) => a + b);

  for (const [hz, decay, amount] of modes) {
    if (hz > rate * .45) continue;
    const w = TAU * vary(hz, .012) / rate;
    const r = Math.exp(-1000 / (vary(decay, .08) * rate));
    const a = 2 * r * Math.cos(w), b = r * r;
    const gain = Math.sin(w) * vary(amount, .15) * level / total;
    const end = Math.min(out.length, start + length + Math.ceil(decay * .008 * rate));
    let y1 = 0, y2 = 0;
    for (let i = start; i < end; i++) {
      const y = a * y1 - b * y2 + (push[i - start] ?? 0) * gain;
      out[i] += y;
      y2 = y1;
      y1 = y;
    }
  }

  let before = 0;
  for (let i = 0; grit && i < .008 * rate && start + i < out.length; i++) {
    const now = noise();
    out[start + i] += (now - before) * .5 * grit * level * Math.min(1, i / length) * Math.exp(-i / (.0011 * rate));
    before = now;
  }
}

// Many close, uneven modes, for small hard parts such as keys, whose clicks are nearly noise. A few
// separate modes would sound like a note. `level(hz)` and `decay(hz)` shape the cluster, and the same
// seed always gives the same modes, so each part keeps its own voice.
export function cluster({ seed, count, from, to, level, decay }) {
  let state = seed * 7919 + 1;
  const random = () => (state = state * 48271 % 2147483647) / 2147483647;
  random();
  return Array.from({ length: count }, (_, i) => {
    const hz = from * (to / from) ** ((i + random()) / count);
    const sign = random() < .5 ? -1 : 1; // mixed phases spread the energy instead of making one spike
    return [hz, decay(hz) * (.7 + .6 * random()), sign * level(hz) * (.35 + 1.3 * random())];
  });
}

// Two surfaces sliding. `speed(seconds)` returns 0 to 1; both loudness and brightness follow it.
export function scrape(out, rate, { at = 0, length, speed, hz, level }) {
  const start = Math.round(at * rate);
  const count = Math.min(out.length - start, Math.round(length * rate));
  let low = 0, band = 0, catching = 0, v = 0;
  for (let i = 0; i < count; i++) {
    if (i % 32 === 0) v = Math.max(0, Math.min(1, speed(i / rate)));
    catching += (noise() - catching) * TAU * 70 / rate; // surfaces catch and slip, never glide evenly
    const f = 2 * Math.sin(Math.PI * hz * (.7 + .5 * v) / rate);
    low += f * band;
    band += f * (noise() - low - 1.1 * band);
    out[start + i] += band * v * level * Math.max(.2, 1 + catching * 9);
  }
}

// The few early echoes of a desk and nearby walls. Without them a computed click sounds glued to the ear.
export function room(out, rate, wet = .12) {
  const dry = out.slice();
  for (const [ms, amount] of [[2.7, .8], [5.9, -.62], [9.4, .5], [14.3, .38], [19.8, -.3], [27.1, .21], [36.7, -.14], [48.2, .09]]) {
    const delay = Math.round(ms / 1000 * rate);
    const soften = Math.exp(-TAU * (5200 - ms * 70) / rate);
    let y = 0;
    for (let i = delay; i < out.length; i++) {
      y += (dry[i - delay] - y) * (1 - soften);
      out[i] += y * amount * wet;
    }
  }
}

// For sounds that repeat quickly, such as detents: keeps `count` versions, each computed when first
// needed, and hands them out at random, never the same one twice running.
export function bank(count, render) {
  let made = [], madeFor = 0, last = 0;
  return rate => {
    if (rate !== madeFor) { made = []; madeFor = rate; }
    last = (last + 1 + Math.floor(Math.random() * (count - 1))) % count;
    return made[last] ??= render(rate);
  };
}

// Adds a finished sound into a longer one
export function mix(out, rate, samples, at, level = 1) {
  const start = Math.round(at * rate);
  const end = Math.min(samples.length, out.length - start);
  for (let i = 0; i < end; i++) out[start + i] += samples[i] * level;
}

let ctx = null;

// Opens the audio device. Browsers only allow it after the user has interacted with the page.
export function wake() {
  if (!ctx && navigator.userActivation?.hasBeenActive === false) return null;
  ctx ??= new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

// Plays what `render(rate)` returns. With `sync`, it skips ahead by the device's own delay, up to that
// many seconds, so later moments in the sound land on their frames. Returns a function that cuts it short.
export function play(render, { pan = 0, sync = 0 } = {}) {
  const audio = wake();
  if (!audio) return () => {};
  const samples = render(audio.sampleRate);
  const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = new AudioBufferSourceNode(audio, { buffer });
  const gain = new GainNode(audio);
  source.connect(gain).connect(new StereoPannerNode(audio, { pan })).connect(audio.destination);
  source.start(0, Math.min(sync, (audio.baseLatency || 0) + (audio.outputLatency || 0)));
  return () => {
    gain.gain.setTargetAtTime(0, audio.currentTime, .004); // a hard cut would click
    source.stop(audio.currentTime + .03);
  };
}
