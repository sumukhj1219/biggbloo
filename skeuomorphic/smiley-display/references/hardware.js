// Everything except the LED screen, drawn in the same units as the reference photo.
const f = v => v.toFixed(1);
const line = points => `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`;

// Coiled cable. Each turn: left end x, y, right end x, y, and how far its front bows upwards.
const TURNS = [
  [182.5, 447, 220, 445.5, 1.5], [181.5, 462.5, 229.5, 461.5, 2.5], [179.5, 478.5, 228.3, 476, 3], [178, 493.5, 226.8, 490.8, 3.5],
  [176.3, 506.7, 225.5, 505.4, 4], [174.5, 520, 223.7, 521, 4.5], [171.8, 532.7, 220.7, 536.6, 5.2], [168.7, 544, 218, 550, 6],
  [164.7, 554.7, 212.7, 564, 6.8], [158.7, 564, 206.5, 576, 7.6], [151.5, 572.5, 199, 587.5, 8.2], [143, 580.5, 190.5, 598, 8.8], [133.5, 588, 181, 608, 9],
];

function strand(x0, y0, x1, y1, bow, from = 0, to = 1, lift = 0) {
  const points = [];
  for (let i = 0; i <= 18; i++) {
    const angle = Math.PI * (from + (to - from) * i / 18);
    const across = (1 - Math.cos(angle)) / 2;
    points.push([x0 + (x1 - x0) * across, y0 + (y1 - y0) * angle / Math.PI - bow * Math.sin(angle) - lift]);
  }
  return line(points);
}

// A tube is one path stroked several times: dark outline, body, lit upper side, thin highlight.
const tube = d => `<path class="tube-0" d="${d}"/><path class="tube-1" d="${d}"/>`;

function cable() {
  let back = '';
  let front = '';
  TURNS.forEach(([lx, ly, rx, ry, bow], i) => {
    const next = TURNS[i + 1];
    if (next) { // sags a little, so each turn rounds the corner before passing behind
      const d = strand(lx, ly, next[2], next[3], -2.2);
      back += `<path class="tube-back" d="${d}"/><path class="tube-back-lit" d="${d}"/>`;
    }
    front += tube(strand(rx, ry, lx, ly, bow))
      + `<path class="tube-2" d="${strand(rx, ry, lx, ly, bow, .1, .9, 1.7)}"/>`
      + `<path class="tube-3" d="${strand(rx, ry, lx, ly, bow, .4, .66, 3.2)}"/>`;
  });
  const neck = 'M213 392C212.5 407 206.5 412 206.5 424C206.5 437 211 444 220 445.5';
  return `<g mask="url(#sk-smiley-fade)">${back}${tube(neck)}
    <path class="tube-2" d="M212 398C211 408 205.3 413 205.3 424C205.3 434 208 439 212 442"/>
    <path class="tube-3" d="M208 427C208.4 433 210 437 212.5 439.5"/>${front}</g>`;
}

// Teeth of the edge connector, spaced along a line
const teeth = (x0, y0, x1, y1, count, dx, dy) => Array.from({ length: count }, (_, i) => {
  const t = i / (count - 1);
  return `M${f(x0 + (x1 - x0) * t)} ${f(y0 + (y1 - y0) * t)}l${dx} ${dy}`;
}).join('');

const HANDLE = 'M344 54L352 50.5Q361 47.5 361 58V152Q361 161.5 353 165.5L344 169';

export const hardware = `
<svg class="absolute inset-0 size-full overflow-visible" viewBox="78 30 294 575" aria-hidden="true">
  <defs>
    <linearGradient id="sk-smiley-fade-g" gradientUnits="userSpaceOnUse" x1="0" y1="568" x2="0" y2="604"><stop stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="sk-smiley-fade" maskUnits="userSpaceOnUse" x="78" y="380" width="294" height="240"><rect x="78" y="380" width="294" height="240" fill="url(#sk-smiley-fade-g)"/></mask>
    <linearGradient id="sk-smiley-side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a6a6b"/><stop offset=".3" stop-color="#565657"/><stop offset=".48" stop-color="#3f3f40"/><stop offset="1" stop-color="#383838"/></linearGradient>
    <linearGradient id="sk-smiley-strip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#858586"/><stop offset=".35" stop-color="#5a5a5b"/><stop offset="1" stop-color="#474748"/></linearGradient>
    <linearGradient id="sk-smiley-under" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4b4b4b"/><stop offset=".45" stop-color="#6b6b6c"/><stop offset=".6" stop-color="#7f7f80"/><stop offset="1" stop-color="#4a4a4b"/></linearGradient>
    <linearGradient id="sk-smiley-chrome" gradientUnits="userSpaceOnUse" x1="355.6" y1="0" x2="366.4" y2="0"><stop offset="0" stop-color="#55555a"/><stop offset=".16" stop-color="#9b9ba1"/><stop offset=".4" stop-color="#8d8d93"/><stop offset=".72" stop-color="#7b7b81"/><stop offset=".9" stop-color="#5e5e63"/><stop offset="1" stop-color="#86868b"/></linearGradient>
    <linearGradient id="sk-smiley-orange" gradientUnits="userSpaceOnUse" x1="296" y1="370" x2="301" y2="394"><stop offset="0" stop-color="#d8923f"/><stop offset=".22" stop-color="#f3a850"/><stop offset=".55" stop-color="#f09d5e"/><stop offset=".85" stop-color="#d9854f"/><stop offset="1" stop-color="#c9772f"/></linearGradient>
    <linearGradient id="sk-smiley-socket" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a5a5b"/><stop offset=".3" stop-color="#434344"/><stop offset="1" stop-color="#262627"/></linearGradient>
    <linearGradient id="sk-smiley-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2cd5a"/><stop offset=".5" stop-color="#d79c22"/><stop offset="1" stop-color="#f0c766"/></linearGradient>
    <linearGradient id="sk-smiley-bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfcdca"/><stop offset=".45" stop-color="#ffffff"/><stop offset=".75" stop-color="#dcdad7"/><stop offset="1" stop-color="#77746f"/></linearGradient>
    <pattern id="sk-smiley-perf" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-12) skewX(-20)"><circle cx="1.3" cy="1.3" r=".55" fill="#b9652f" opacity=".6"/></pattern>
    <filter color-interpolation-filters="sRGB" id="sk-smiley-soft" x="-50%" y="-20%" width="200%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
    <filter color-interpolation-filters="sRGB" id="sk-smiley-wide" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>

  <path class="cast" filter="url(#sk-smiley-wide)" d="M104 128L334 62L364 84L364 372L118 420L96 408Z"/>

  ${cable()}

  <!-- Underside: foot, body, printed labels -->
  <path fill="#343435" d="M125 405L133 415.5L192 402Q195.5 400.5 195 397V391Z"/>
  <path fill="none" stroke="#77777a" stroke-width=".8" d="M133 411L189 398Q192 397 192 394"/>
  <path fill="url(#sk-smiley-under)" d="M84 401L92 406Q104 409.5 114 410.5L236 384L343 361L355 355L330 342Z"/>
  <g fill="none" stroke="#c0a556" stroke-width=".8">
    <path d="M107 403.5L110 408L117 406.4M139 397.5L193 385.6L200 389L146 401Z"/>
    <ellipse cx="127" cy="402" rx="7" ry="3.2" transform="rotate(-12 127 402)"/>
    <path d="M123.5 402.5Q127.5 405 130.5 401"/>
  </g>
  <path fill="#c0a556" d="M146 397.6L188 388.4L191.5 390L150 399.2Z" opacity=".75"/>

  <!-- Edge connector and orange flex cable -->
  <path fill="#3b3b3d" d="M245 381L263 377L264 385L252 390Z"/>
  <path fill="#8b8583" d="M240 380L334 358.5L338 367L258 386Z"/>
  <path fill="#d9a08a" opacity=".5" d="M262 380L332 364L334 368L262 385Z"/>
  <path fill="#262627" d="M241 371.5L313 355.5L316 363.5L246 380Z"/>
  <path class="pins" d="${teeth(245, 372.5, 311, 357.8, 34, 1.4, 3.6)}"/>
  <path class="pins pins-lower" d="${teeth(247.5, 376.7, 313, 362, 34, 1.4, 3)}"/>
  <path fill="#454547" d="M312 357L331 352.5L340 357.5L350 360V367L336 371.5L330 363.5L316 366Z"/>
  <path fill="#2a2a2b" d="M334 361L350 360V367L336 371.5Z"/>
  <ellipse cx="337.2" cy="377.4" rx="4.7" ry="8.4" fill="#8d5212" transform="rotate(-8 337.2 377.4)"/>
  <path fill="#c98a2c" d="M331 369Q338 367.5 341 374Q343 383 338 385.5Q340 377 331 369Z"/>
  <path fill="url(#sk-smiley-orange)" d="M263 384.5L331 369.2Q334.5 380 338 385.6L272 400Q265.5 398 263 384.5Z"/>
  <path fill="url(#sk-smiley-perf)" d="M263 384.5L331 369.2Q334.5 380 338 385.6L272 400Q265.5 398 263 384.5Z"/>
  <path fill="none" stroke="#ffc67c" stroke-width=".9" d="M263.3 385L331 369.8"/>

  <!-- Cable socket -->
  <path fill="#1b1b1c" opacity=".45" filter="url(#sk-smiley-soft)" d="M202 382H226L224 390H204Z"/>
  <path fill="url(#sk-smiley-socket)" d="M205 381Q213 377 221.7 380L220 395Q212 399.5 204 395.5Z"/>
  <path fill="#d9b14a" d="M204.3 394Q212 398 219.8 394L218 398.5Q211.5 401 205.8 398.5Z"/>
  <path fill="#f6dd92" d="M208 396.4Q211 397.3 214 396.9L213.5 399.2Q211 399.5 208.5 399Z"/>

  <!-- Rim below the screen -->
  <path fill="#303031" d="M80.8 400.6L322.5 348.6L329 345.2L333 348L324.5 353.2L88 404Z"/>

  <path fill="#39393a" d="M322.5 349L329 345.2L343.8 358L331 361L324 353.4Z"/>

  <!-- Latch behind the side panel -->
  <path fill="#96938e" d="M356 277.5L361.5 275.5L362.5 279L360 282ZM356 336.5L361 339L362.5 335L360 333Z"/>
  <path fill="#3f3b37" d="M354.5 279L359 280.5L365.5 291V329.5L360 337L354.5 336.5Z"/>
  <path fill="none" stroke="#8c8984" stroke-width=".8" d="M359 280.5L365.5 291"/>
  <path fill="#f2efea" d="M358.5 304L359.8 304.5L359.2 311L358 310.5Z"/>
  <rect x="365" y="291" width="5.4" height="18.6" fill="url(#sk-smiley-bar)"/>
  <rect x="365" y="310.4" width="5.4" height="19" fill="url(#sk-smiley-bar)"/>

  <!-- Side of the screen frame, the groove, then the side panel -->
  <path fill="url(#sk-smiley-strip)" d="M322.5 32.5L329 36V345.5L322.5 349Z"/>
  <path class="seam" d="M322.5 70.2L329 72.6M322.5 107.8L329 110M322.5 146.5L329 148.5M322.5 185.3L329 187M322.5 224.3L329 226.2M322.5 263.5L329 266.5M322.5 304L329 306.7"/>
  <path fill="#1c1c1d" d="M329 38L333 36.5V348L329 345.5Z"/>
  <path fill="url(#sk-smiley-side)" d="M333 35.8L355 47V354Q355 355.5 353.5 356L343.5 358L333 348Z"/>
  <path fill="none" stroke="#8a8a8b" stroke-width=".8" d="M333.4 36.2V347.5"/>
  <path fill="none" stroke="#5c5c5d" stroke-width=".7" d="M333.3 348L343.5 353.5L354.6 351"/>

  <!-- スマイリー ("smiley"), reading upwards on the side panel -->
  <g class="kana" transform="matrix(0 -1.22 .98 .42 338 145.5)">
    <path d="M2 2H10Q8.5 7 1 11M6.5 6.5L11 11"/>
    <path d="M14 2.5H24Q22.5 6 19 8M16.5 6L20.5 10.5"/>
    <path d="M36 1Q33 5 27 7.5M32.5 4.5V12"/>
    <path d="M42 1.5V7M48.5 1V6Q48.5 10 43.5 12"/>
    <path d="M54 6H64"/>
  </g>

  <!-- Handle -->
  <path fill="none" stroke="#111" stroke-width="7" opacity=".5" filter="url(#sk-smiley-soft)" d="M345 62L352 66V150L345 160"/>
  <ellipse cx="342.8" cy="54.5" rx="4.2" ry="6.8" fill="#0f0f10"/>
  <ellipse cx="342.8" cy="168.5" rx="4.2" ry="6.8" fill="#0f0f10"/>
  <path fill="none" stroke="#4e4e53" stroke-width="10.8" d="${HANDLE}"/>
  <path fill="none" stroke="url(#sk-smiley-chrome)" stroke-width="9.8" d="${HANDLE}"/>
  <path fill="none" stroke="#242426" stroke-width="3.4" stroke-linecap="round" opacity=".75" filter="url(#sk-smiley-soft)" d="M344 57L351 54M345 171L351 168"/>
  <path fill="none" stroke="#c9c9ce" stroke-width="1.4" stroke-linecap="round" opacity=".85" d="M346 49.5L352 47.2Q359 45 362.5 50"/>
  <path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" d="M361 56V149"/>
  <path fill="none" stroke="#e9e9ec" stroke-width="1.3" stroke-linecap="round" d="M352 163.5Q355 162 356.5 159.5"/>

  <!-- Push button and dial. Each is a true circle placed with one matrix, so the dial turns in perspective.
       The bar's three strokes turn separately, which keeps their highlight on the lit side. -->
  ${[['bounce', 230.5, 'M-6.4 -7L6.4 7M6.4 -7L-6.4 7'], ['dial', 267.8, 'M-6 -8.8L6 8.8']].map(([name, y, d]) => `
  <g class="control ${name}-control" transform="matrix(.63 .265 0 1 344.5 ${y})">
    <circle r="14.6" fill="#161617"/><circle class="control-face" cx=".4" cy=".2" r="13.4"/>
    <g class="control-mark">
      <g transform="translate(1 .8)"><path class="mark mark-shade" d="${d}"/></g>
      <path class="mark mark-gold" d="${d}"/>
      <g transform="translate(-1.1 -.3)"><path class="mark mark-lit" d="${d}"/></g>
    </g>
    <path fill="none" stroke="#b9b9bd" stroke-width="1" stroke-linecap="round" opacity=".8" d="M-11.6 -4Q-9.5 -10.5 -1.6 -12.3"/>
  </g>`).join('')}

  <!-- Rating label -->
  <g transform="matrix(1 .38 0 1 339.5 293)">
    <rect y="4" width="12.4" height="16.6" fill="#1f1f20"/>
    <path class="hatch" d="${teeth(.5, 0, 10.5, 0, 8, .8, 3.2)}${teeth(1.3, 22.3, 11.3, 22.3, 8, -.8, 4)}"/>
    <text x="6.2" y="11.4">SMILE</text><text x="6.2" y="17.6">TUNE</text>
  </g>

  <g class="lamp"><ellipse class="lamp-glow" cx="345.7" cy="332" rx="7" ry="8" filter="url(#sk-smiley-soft)"/>
    <ellipse class="lamp-hole" cx="345.7" cy="332" rx="3.7" ry="4.4"/><ellipse class="lamp-on" cx="345.7" cy="332" rx="3" ry="3.7"/></g>
</svg>`;
