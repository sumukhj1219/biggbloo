// Lettering drawn as strokes, so the display looks the same whichever fonts are installed.

// Digits in a 34 x 52 box
export const DIGITS = {
  2: '<path d="M3 17C3 8 8.5 3 17 3C25.5 3 31 8 31 15.500C31 23 26 27 18 32C8 38 3 41 3 49H35"/>',
  0: '<ellipse cx="17" cy="26" rx="14.5" ry="23"/><path class="dot" d="M13.5 22H20.500V30H13.500Z"/>',
  5: '<path d="M31 3H5L4 26C8 21.5 12 20 17 20C26 20 31.5 26 31.5 34.500C31.5 43 26 49 17 49C10 49 5 46 2.5 40"/>',
  7: '<path d="M3 3H31C21 17 14.5 32 12.5 52"/>',
};

// Small letters: baseline at 0, one letter every 10.95
export const ADVANCE = 10.95;
const LETTERS = {
  h: 'M1 0V-16.500M1 -6.500C1 -10 3 -11.6 5 -11.600C7.5 -11.6 8.6 -10 8.6 -7.500V0',
  a: 'M1.2 -8.500C1.6 -10.6 3 -11.6 5 -11.600C7.4 -11.6 8.4 -10.4 8.4 -8V-1.600C8.4 -.4 8.8 0 9.6 0M8.4 -7C5 -6.6 .8 -6.4 .8 -3C.8 -1 2.2 .2 4.2 .2C6.6 .2 8.4 -1.4 8.4 -4',
  p: 'M1 -11.500V4.500M1 -5.700C1 -9.5 2.6 -11.6 4.9 -11.600C7.4 -11.6 8.9 -9.2 8.9 -5.700C8.9 -2.2 7.4 .2 4.9 .2C2.6 .2 1 -2 1 -5.7',
  y: 'M.5 -11.500L4.9 0M9.2 -11.500L4.7 1.500C3.9 3.8 3 4.5 .8 4.5',
  n: 'M1 0V-11.500M1 -6.500C1 -10 3 -11.6 5 -11.600C7.5 -11.6 8.6 -10 8.6 -7.500V0',
  e: 'M1 -6H8.800C8.8 -9.6 7.4 -11.6 4.9 -11.600C2.4 -11.6 .8 -9.3 .8 -5.700C.8 -2.1 2.4 .2 5 .2C7 .2 8.3 -.9 8.7 -2.7',
  w: 'M.3 -11.500L2.4 0L4.8 -9L7.2 0L9.3 -11.5',
  r: 'M1.8 -11.500V0M1.8 -6C1.8 -9.6 3.8 -11.6 8.5 -11.2',
  '!': 'M4.8 -16V-5M4.8 -2V.4',
};

export const GREETING = 'happy new year!';

// One element per typed character, ending with the smiley
export const greeting = [...GREETING].map((letter, i) =>
  `<path class="letter${letter === '!' ? ' heavy' : ''}" transform="translate(${(i * ADVANCE).toFixed(2)} 0)" d="${LETTERS[letter] ?? ''}"/>`).join('')
  + `<g class="letter" transform="translate(180 -8)"><circle r="12"/><path d="M-5.5 3.500C-3 6.8 3 6.8 5.5 3.5"/><ellipse class="eye" cx="-2.7" cy="-3" rx="1.2" ry="2.2"/><ellipse class="eye" cx="2.7" cy="-3" rx="1.2" ry="2.2"/></g>`;
