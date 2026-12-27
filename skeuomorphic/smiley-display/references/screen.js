// The LED matrix: a staggered grid of dots projected onto the tilted front face of the device.
const COLS = 70;
const ROWS = 72;

// Corners of the face in drawing units: top left, top right, bottom right, bottom left
export const FACE = [[90, 106.5], [322.5, 32.5], [322.5, 349], [81, 401]];
export const BOX = { x: 78, y: 30, w: 248, h: 374 }; // area covered by the canvas

// Projects a point on the flat face (0..1, 0..1) into the drawing, with true perspective.
export const project = (() => {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = FACE;
  const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
  const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
  const d = ax * by - bx * ay;
  const g = (sx * by - bx * sy) / d;
  const h = (ax * sy - sx * ay) / d;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w];
  };
})();

// The smiley's size on the flat face, and where it sits when at rest
export const RADIUS = { u: .28, v: .22 };
export const HOME = { u: .502, v: .776 };

const dots = [];
for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++) {
    const u = (col + (row % 2 ? .78 : .28)) / COLS;
    const v = (row + .5) / ROWS;
    const [px, py] = project(u, v);
    const pitch = project(u + 1 / COLS, v)[0] - px;
    dots.push({ px, py, pitch, u, v, level: 0 });
  }
}

const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;

function smileLine(x, y) {
  const [dx, dy] = [(x - .08) / .69, (y - .155) / .68];
  if (dy > 0 && Math.abs(Math.hypot(dx, dy) - 1) < .034 + .026 * dy) return true;
  return Math.abs(Math.abs(dx) - 1) < .13 && Math.abs(dy + .02 + (Math.abs(dx) - 1) * .5) < .055; // cheek ticks
}

function heart(x, y, cx, cy) {
  const [a, b] = [Math.abs(x - cx) / .2, (cy - y) / .23 + .1];
  return a * a + (b * 1.1 - .75 * Math.sqrt(a)) ** 2 < .8;
}

// Each expression says which parts of the face are dark. `open` runs from 0 (blinking) to 1.
const LEFT = [-.146, -.345];
const RIGHT = [.371, -.355];
const eye = (x, y, [cx, cy], gaze, open) => inEllipse(x, y, cx + gaze.x, cy + gaze.y, .108, Math.max(.045, .32 * open));
const closed = (x, y, [cx, cy]) => { // a happy, upturned arc
  const [dx, dy] = [(x - cx) / .17, (y - cy - .08) / .24];
  return dy < 0 && Math.abs(Math.hypot(dx, dy) - 1) < .24;
};
export const EXPRESSIONS = [
  { name: 'smiling', dark: (x, y, g, o) => eye(x, y, LEFT, g, o) || eye(x, y, RIGHT, g, o) || smileLine(x, y) },
  { name: 'winking', dark: (x, y, g, o) => eye(x, y, LEFT, g, o) || closed(x, y, RIGHT) || smileLine(x, y) },
  { name: 'surprised', dark: (x, y, g, o) => eye(x, y, LEFT, g, o) || eye(x, y, RIGHT, g, o) || inEllipse(x, y, .1, .42, .2, .26) },
  { name: 'in love', dark: (x, y) => heart(x, y, ...LEFT) || heart(x, y, ...RIGHT) || smileLine(x, y) },
];

// LED colours: the dot itself, and the light it spills onto the panel
export const COLOURS = [
  { name: 'yellow', dot: [243, 236, 174], wash: [65, 57, 7] },
  { name: 'pink', dot: [255, 178, 212], wash: [74, 13, 42] },
  { name: 'blue', dot: [176, 220, 255], wash: [10, 40, 76] },
  { name: 'green', dot: [186, 250, 180], wash: [14, 60, 18] },
  { name: 'white', dot: [246, 246, 250], wash: [50, 50, 55] },
];

export function createScreen(canvas) {
  const scale = 1.75 * Math.ceil(window.devicePixelRatio || 1); // drawn at twice its size for smooth dots
  canvas.width = Math.round(BOX.w * scale);
  canvas.height = Math.round(BOX.h * scale);
  const toUnits = ctx => ctx.setTransform(scale, 0, 0, scale, -BOX.x * scale, -BOX.y * scale);
  const disc = (ctx, dot, r) => {
    ctx.moveTo(dot.px + dot.pitch * r, dot.py);
    ctx.ellipse(dot.px, dot.py, dot.pitch * r, dot.pitch * r * 1.12, 0, 0, 7);
  };

  // The unlit panel never changes, so it is drawn once.
  const panel = document.createElement('canvas');
  panel.width = canvas.width;
  panel.height = canvas.height;
  const base = panel.getContext('2d');
  toUnits(base);
  const outline = new Path2D(`M${FACE.map(corner => corner.join(' ')).join('L')}Z`);
  const sheen = base.createLinearGradient(290, 40, 120, 400);
  sheen.addColorStop(0, '#343435');
  sheen.addColorStop(.45, '#303031');
  sheen.addColorStop(1, '#272728');
  base.fillStyle = sheen;
  base.fill(outline);
  base.save();
  base.clip(outline);
  base.beginPath();
  for (const dot of dots) disc(base, dot, .34);
  base.fillStyle = '#0a0a0b';
  base.fill();
  base.restore();
  base.lineWidth = .7;
  base.strokeStyle = '#4c4c4e'; // thin lit edge of the panel
  base.stroke(outline);

  const ctx = canvas.getContext('2d');
  // Brightness is grouped into steps so each step is one fill.
  const STEPS = 10;
  const buckets = Array.from({ length: STEPS + 1 }, () => []);

  // Moves every dot towards its target and draws. Returns true while anything is still changing.
  // `isDark` receives positions within the smiley, whose outline is the unit circle around `centre`.
  return function draw({ isDark, centre, colour, power, moving, elapsed }) {
    for (const bucket of buckets) bucket.length = 0;
    let changing = false;
    for (const dot of dots) {
      const x = (dot.u - centre.u) / RADIUS.u;
      const y = (dot.v - centre.v) / RADIUS.v;
      const inside = x * x + y * y < 1;
      const target = power && inside && !isDark(x, y) ? 1 : 0;
      if (dot.level !== target) {
        // LEDs come on faster than they fade. While the smiley moves, its thin features must clear
        // quickly or they wash out, but the dots it leaves behind keep a soft trail.
        const step = elapsed / (target ? 70 : moving && inside ? 30 : 170);
        dot.level = target ? Math.min(1, dot.level + step) : Math.max(0, dot.level - step);
        changing ||= dot.level !== target;
      }
      const index = Math.round(dot.level * STEPS);
      if (index) buckets[index].push(dot);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(panel, 0, 0);
    toUnits(ctx);
    // First the light spilling onto the panel between the dots, then the dots over it
    for (const [radius, rgb] of [[.68, colour.wash], [.29, colour.dot]]) {
      buckets.forEach((bucket, index) => {
        if (!bucket.length) return;
        ctx.globalAlpha = index / STEPS;
        ctx.fillStyle = `rgb(${rgb.join(' ')})`;
        ctx.beginPath();
        for (const dot of bucket) disc(ctx, dot, radius);
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;
    return changing;
  };
}

export const resetDots = () => { for (const dot of dots) dot.level = 0; };
