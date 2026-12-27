import { DIGITS, greeting } from './glyphs.js';
import { hull, path, rounded, shift } from './shapes.js';

export const VIEW = { x: 4, y: 116, w: 400, h: 362 };

// Depth: which way each solid extends away from its front face
const DISPLAY_DEPTH = [-15.5, 2];
const BASE_DEPTH = [-11, 25];
const part = ([dx, dy], amount) => [dx * amount, dy * amount];

const display = {
  face: rounded([[43, 181.7], [329.5, 150.2], [344.2, 262.2], [57.6, 293.2]], 29),
  groove: rounded([[59, 194.3], [317.4, 165.1], [328.4, 248.6], [70.2, 277.7]], 17),
  screen: rounded([[67.8, 200.7], [311.2, 174], [319.9, 241.8], [76.1, 269]], 11),
  screws: [[62.2, 188.3], [314.7, 160.6], [326.9, 253.9], [73.9, 282.2]],
};
const base = {
  face: rounded([[65.3, 316], [350.4, 284.1], [384.8, 376.4], [96.2, 408.6]], [26, 34, 32, 34]),
  groove: rounded([[82.7, 327.2], [341.2, 297.9], [365.8, 366.2], [107.6, 395.4]], [15, 15, 15, 20]),
  well: rounded([[92.5, 331], [337, 304], [356, 361], [110.8, 388.2]], [9, 9, 9, 13]),
  screws: [[84.4, 321.1], [337.7, 292.3], [364.5, 369.5], [111.7, 396.9]],
};
const solid = (face, depth) => path(hull([...face, ...shift(face, depth)]));

// Keycaps, all drawn at the first key's position and moved along the row. The camera sees less of each
// key's left side further along, so `turn` pulls the left corners in.
const capTop = rounded([[116.5, 316], [158, 310.3], [173, 350.5], [127, 355]], [11, 11, 10, 15]);
const capOutline = (turn) => path(hull([
  ...capTop,
  ...rounded([[100 + turn, 330.5 - turn * .3], [155, 324], [171, 374], [116.5 + turn * .6, 380.2]], [6, 8, 8, 10]),
]));
export const KEYS = [
  { digit: 2, colour: 'lime', at: [0, 0], turn: .5 },
  { digit: 0, colour: 'pink', at: [60, -6], turn: 5 },
  { digit: 2, colour: 'lime', at: [119, -13], turn: 7.5 },
  { digit: 7, colour: 'pink', at: [178.5, -19.5], turn: 9.5 },
];

const stops = (list) => list.map(([at, name, opacity]) =>
  `<stop offset="${at}" class="${name}"${opacity === undefined ? '' : ` stop-opacity="${opacity}"`}/>`).join('');
const linear = (id, [x1, y1, x2, y2], list) =>
  `<linearGradient id="nyk-${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;

const capPaint = (colour) => `
  ${linear(`${colour}-side`, [106, 320, 122, 374], [[0, `${colour}-side-lit`], [.45, `${colour}-side`], [1, `${colour}-side-dark`]])}
  ${linear(`${colour}-front`, [118.5, 364, 125.5, 366], [[0, `${colour}-front`, 0], [1, `${colour}-front`, 1]])}
  ${linear(`${colour}-top`, [118, 338, 169, 330], [[0, `${colour}-top-pale`], [.36, `${colour}-top-pale`], [.62, `${colour}-top`], [1, `${colour}-top-deep`]])}
  ${linear(`${colour}-edge`, [160, 362, 172, 360], [[0, `${colour}-rim`, 0], [.75, `${colour}-rim`, .6], [1, `${colour}-rim`, .15]])}`;

const screws = (list) => list.map(([x, y]) => `
  <g transform="translate(${x} ${y})"><ellipse cx="-1.2" cy="1.9" rx="3.6" ry="3.4" class="screw-shadow"/><circle r="3.5" class="screw"/><circle cx=".5" cy="-.1" r="1.5" class="screw-hole"/></g>`).join('');

const key = ({ digit, colour, at, turn }, i) => `
  <g transform="translate(${at})"><g class="key" data-key="${i}">
    <path d="${capOutline(turn)}" fill="url(#nyk-${colour}-side)"/>
    <g clip-path="url(#nyk-cap-${i})">
      <path d="M100 340L128 342L180 336V385H100Z" fill="url(#nyk-${colour}-front)"/>
      <path d="M95 300H180V385H95Z" fill="url(#nyk-cap-shade)" mask="url(#nyk-front-only)"/>
      <path d="M150 345H176V385H150Z" fill="url(#nyk-${colour}-edge)"/>
    </g>
    <path d="${capOutline(turn)}" class="cap-line"/>
    <path d="${path(capTop)}" fill="url(#nyk-${colour}-top)"/>
    <g clip-path="url(#nyk-cap-top)">
      <ellipse cx="146" cy="333" rx="17" ry="17" class="${colour}-dish" fill="url(#nyk-dish)"/>
      <path d="${path(capTop)}" class="cap-rim ${colour}-rim-line"/>
    </g>
    <g class="key-digit" transform="matrix(.5 -.048 .115 .37 133.2 325)">${DIGITS[digit]}</g>
    <path d="${capOutline(turn)}" class="sunk" fill="url(#nyk-sunk)"/>
  </g></g>`;

// Flat ribbon with a printed wood grain
const grain = Array.from({ length: 19 }, (_, i) => {
  const x = 156.5 + i * 3.9;
  const y = -i * .43;
  const bend = Math.sin(i * Math.PI / 18) ** 4 * 3.4;
  return `M${x} ${276 + y}c${1 + bend} 4 ${-bend} 7 ${1.5} 11s${bend} 6 ${2} 9 ${1 - bend} 5 1.5 9`;
}).join('');

const strands = (name) => `
  <g class="cord" data-cord="${name}"><path class="cord-edge"/><path class="cord-core"/><path class="cord-upper"/><path class="cord-lower"/><path class="cord-weave-upper"/><path class="cord-weave-lower"/></g>`;

export const artwork = `
<defs>
  ${KEYS.map(({ turn }, i) => `<clipPath id="nyk-cap-${i}"><path d="${capOutline(turn)}"/></clipPath>`).join('')}
  <clipPath id="nyk-cap-top"><path d="${path(capTop)}"/></clipPath>
  <clipPath id="nyk-screen"><path d="${path(display.screen)}"/></clipPath>
  <clipPath id="nyk-ribbon"><path d="M155 270L227 262L232.5 297.500L163 305.500Z"/></clipPath>
  <clipPath id="nyk-base-side"><path d="${solid(base.face, BASE_DEPTH)}"/></clipPath>
  <!-- A pressed key sinks behind the front lip of the well, but may stand above its back edge -->
  <clipPath id="nyk-well"><path d="${path(base.well)}"/><path d="M80 200H420V338H349L98 346L85 332Z"/></clipPath>
  ${capPaint('lime')}${capPaint('pink')}
  ${linear('cap-shade', [134, 349, 137, 379], [[0, 'dark', .05], [.3, 'dark', .34], [1, 'dark', .58]])}
  ${linear('front-paint', [116, 363.5, 127, 366.5], [[0, 'white', .28], [1, 'white']])}
  <mask id="nyk-front-only" maskUnits="userSpaceOnUse" x="90" y="300" width="95" height="90"><path d="M90 300H185V390H90Z" fill="url(#nyk-front-paint)"/></mask>
  ${linear('sunk', [104, 366, 150, 334], [[0, 'dark', .68], [.42, 'dark', .16], [.7, 'dark', 0]])}
  <radialGradient id="nyk-dish">${stops([[0, 'dish', .75], [.55, 'dish', .5], [1, 'dish', 0]])}</radialGradient>
  ${linear('display-face', [180, 165, 194, 280], [[0, 'display-top'], [1, 'display-low']])}
  ${linear('display-side', [40, 188, 48, 298], [[0, 'display-side-lit'], [.22, 'display-side'], [.75, 'display-side'], [1, 'display-side-lit']])}
  ${linear('display-inset', [190, 180, 200, 262], [[0, 'inset-top'], [1, 'inset-low']])}
  ${linear('screen-paint', [190, 187, 197, 256], [[0, 'screen-dark'], [.16, 'screen'], [1, 'screen-low']])}
  ${linear('screen-right', [296, 215, 317, 213], [[0, 'dark', 0], [1, 'dark', .5]])}
  ${linear('base-face', [80, 380, 365, 320], [[0, 'base-left'], [.35, 'base'], [.6, 'base-cool'], [1, 'base-right']])}
  ${linear('base-side-paint', [58, 0, 376, 0], [[0, 'side-lit'], [.09, 'side-mid'], [.19, 'side-dark'], [.33, 'side-dark'], [.7, 'side-mid'], [.93, 'side-mid'], [1, 'side-lit']])}
  ${linear('base-inset', [100, 330, 350, 366], [[0, 'base-inset-lit'], [.18, 'base-inset-dark'], [.7, 'base-inset-dark'], [1, 'base-inset-lit']])}
  ${linear('ribbon-paint', [190, 268, 196, 303], [[0, 'ribbon-shade'], [.45, 'ribbon-mid'], [1, 'ribbon-lit']])}
  ${linear('plug-paint', [50, 358, 56, 397], [[0, 'plug-lit'], [.52, 'plug'], [.58, 'plug-lit'], [.68, 'plug-dark'], [1, 'plug-deep']])}
  ${linear('fade-paint', [350, 0, 402, 0], [[0, 'white'], [1, 'white', 0]])}
  <mask id="nyk-fade" maskUnits="userSpaceOnUse" x="0" y="90" width="420" height="400"><path d="M0 90H404V490H0Z" fill="url(#nyk-fade-paint)"/></mask>
</defs>

<g class="page-shadow">
  <path d="${solid(base.face, BASE_DEPTH)}"/><path d="${solid(display.face, DISPLAY_DEPTH)}"/>
</g>

<g mask="url(#nyk-fade)">${strands('top')}</g>
${strands('loop')}
${strands('back')}

<g class="part-ribbon">
  <g clip-path="url(#nyk-ribbon)"><path d="M150 255H240V310H150Z" fill="url(#nyk-ribbon-paint)"/><path class="grain" d="${grain}"/></g>
</g>

<g class="part-display">
  <path d="${solid(display.face, DISPLAY_DEPTH)}" fill="url(#nyk-display-side)"/>
  <path class="seam" d="${path(shift(display.face, part(DISPLAY_DEPTH, .5)))}"/>
  <path d="${path(display.face)}" fill="url(#nyk-display-face)" class="display-face"/>
  <path d="${path(shift(display.groove, [.5, 1]))}" class="groove-light"/>
  <path d="${path(display.groove)}" fill="url(#nyk-display-inset)" class="groove"/>
  <path d="${path(shift(display.screen, [.2, 1]))}" class="groove-light"/>
  <path d="${path(display.screen)}" fill="url(#nyk-screen-paint)"/>
  <path d="${path(display.screen)}" fill="url(#nyk-screen-right)"/>
  <g clip-path="url(#nyk-screen)">
    <g class="digits" transform="matrix(1 -.106 .125 1 85.5 207.8)">
      ${[0, 1, 2, 3].map((i) => `<g class="digit" transform="translate(${i * 59} 0)"></g>`).join('')}
      <path class="cursor" d="M0 -3V54"/>
    </g>
    <g class="greeting" transform="matrix(1 -.111 .11 1 97 240.9)">${greeting}</g>
  </g>
  ${screws(display.screws)}
</g>

<g class="part-base">
  <path d="${solid(base.face, BASE_DEPTH)}" fill="url(#nyk-base-side-paint)"/>
  <path class="seam" d="${path(shift(base.face, part(BASE_DEPTH, .52)))}"/>
  <g clip-path="url(#nyk-base-side)"><ellipse class="plug-shadow" cx="77" cy="379" rx="10" ry="24" transform="rotate(-18 77 379)"/></g>
  <path d="${path(base.face)}" fill="url(#nyk-base-face)" class="base-face"/>
  <path d="${path(shift(base.groove, [.4, 1]))}" class="groove-light"/>
  <path d="${path(base.groove)}" fill="url(#nyk-base-inset)" class="groove"/>
  <path d="${path(base.well)}" class="well"/>
  ${screws(base.screws)}
  <g clip-path="url(#nyk-well)">${KEYS.map(key).join('')}</g>

  <path d="${path(rounded([[27.5, 363], [40, 361], [46, 396], [34, 393]], [6, 3, 3, 6]))}" class="plug-end"/>
  <path d="${path(rounded([[31.5, 362.2], [70.5, 356.8], [80, 390.8], [39.5, 397.2]], [5, 4, 4, 4]))}" fill="url(#nyk-plug-paint)"/>
  <path class="plug-glint" d="M69.5 360.500L77.5 388M34 366L38.5 381"/>
  <g class="boot">
    ${['edge', 'body', 'shade', 'light', 'ribs'].map((name) => `<path class="boot-${name}" d="M36.5 379C25 380 16.5 387 16.5 399C16.5 410 21 418 27.5 425.5"/>`).join('')}
  </g>
</g>

<g class="focus">${KEYS.map(({ at, turn }) => `<path class="focus-ring" transform="translate(${at})" d="${capOutline(turn)}"/>`).join('')}</g>`;
