import * as THREE from "three";

/**
 * A long red cloth tied by two corners (to the tips of two gopurams) and left to the wind, with an
 * ornate gold Surya — the radiant sun of the Mahabharata — in its middle. It is a small mass-spring cloth
 * (Verlet particles held at their rest spacing): gravity pulls it down, a gusting wind pushes on
 * each triangle's face, and the folds and flutter come out of that rather than being drawn in.
 * Its outline is irregular, like a hand-cut length of cloth: it narrows unevenly along its length
 * and its free end is cut uneven. Build once, then call `update(seconds)` per frame.
 */

/** Particles across the tied edge and along the cloth's length. */
const COLUMNS = 11;
const ROWS = 40;
/** The tied edge is a little longer than the gap between the knots, so it hangs slack between them. */
const SLACK = 1.06;
const GRAVITY = 7;
/** Wind: base push, how much the gusts add on top, and a slight lift. */
const WIND = 24;
const GUST = 0.35;
const WIND_LIFT = 0.25;
/** Velocity kept per step (1 = no air drag). */
const DAMPING = 0.985;
/** Constraint passes per step: more is stiffer cloth. */
const ITERATIONS = 12;
const STEP = 1 / 60;
/** At most this many steps per frame, so a stalled tab doesn't spiral. */
const MAX_STEPS = 3;
/** Steps run at build time so the cloth first appears already blown out, not falling into place. */
const SETTLE_STEPS = 240;
const RED = "#a8121a";

/** Width along the cloth (v: 0 at the knots, 1 at the free end), as a share of the tied edge. */
const widthAt = (v: number) =>
  1 - 0.32 * v + v * (0.09 * Math.sin(v * 9 + 0.5) + 0.05 * Math.sin(v * 23 + 1.3));
/** How much longer or shorter (in rows) each column runs at the free end, so the end is cut uneven. */
const endCut = (u: number) => 0.9 * Math.sin(u * 5.1 + 0.4) + 0.5 * Math.sin(u * 11.7 + 2.1);

/**
 * Ornate gold Surya on red: a large shaded disc, a ring of beads, a ring of scalloped petals, and
 * long wavy flame rays (S-curved, tapering to a point) alternating with shorter ones.
 */
const sunTexture = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;
  /** Tip of the long rays. */
  const R = width * 0.47;
  const disc = R * 0.36;
  const petalRing = disc * 1.32;

  // Gold that brightens outwards from a deeper bronze at the centre, for the rays.
  const rayGold = ctx.createRadialGradient(cx, cy, disc, cx, cy, R);
  rayGold.addColorStop(0, "#b8862a");
  rayGold.addColorStop(0.5, "#e6b850");
  rayGold.addColorStop(1, "#f3d27a");

  /** A wavy, tapering flame ray along `angle`, from radius `from` to `to`. */
  const ray = (angle: number, from: number, to: number, baseWidth: number, wave: number) => {
    const N = 24;
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = from + (to - from) * t;
      // S-curve sideways, growing towards the tip.
      const side = Math.sin(t * Math.PI * 1.6) * wave * t;
      const half = (baseWidth / 2) * Math.pow(1 - t, 1.2);
      const x = cx + ux * r - uy * side;
      const y = cy + uy * r + ux * side;
      left.push([x - uy * half, y + ux * half]);
      right.push([x + uy * half, y - ux * half]);
    }
    ctx.beginPath();
    ctx.moveTo(...left[0]);
    for (const pt of left) ctx.lineTo(...pt);
    for (const pt of right.reverse()) ctx.lineTo(...pt);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  ctx.fillStyle = rayGold;
  ctx.strokeStyle = "rgba(90, 50, 10, 0.55)";
  ctx.lineWidth = width * 0.004;
  ctx.lineJoin = "round";
  const RAYS = 16;
  // Short rays first, so the long ones sit over them.
  for (let i = 0; i < RAYS; i++) {
    const a = ((i + 0.5) / RAYS) * Math.PI * 2;
    ray(a, disc * 1.1, R * 0.68, disc * 0.32, R * 0.05);
  }
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    ray(a, disc * 1.1, R, disc * 0.4, R * 0.08);
  }

  // Ring of scalloped petals around the disc.
  const PETALS = 28;
  ctx.fillStyle = "#d9a641";
  for (let i = 0; i < PETALS; i++) {
    const a = (i / PETALS) * Math.PI * 2;
    const px = cx + Math.cos(a) * petalRing * 0.92;
    const py = cy + Math.sin(a) * petalRing * 0.92;
    ctx.beginPath();
    ctx.ellipse(px, py, disc * 0.2, disc * 0.13, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Gold collar the petals sit on.
  const collar = ctx.createRadialGradient(cx, cy, disc, cx, cy, disc * 1.2);
  collar.addColorStop(0, "#a8761f");
  collar.addColorStop(1, "#e0b04a");
  ctx.fillStyle = collar;
  ctx.beginPath();
  ctx.arc(cx, cy, disc * 1.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ring of beads.
  const BEADS = 32;
  for (let i = 0; i < BEADS; i++) {
    const a = (i / BEADS) * Math.PI * 2;
    const bx = cx + Math.cos(a) * disc * 1.08;
    const by = cy + Math.sin(a) * disc * 1.08;
    const bead = ctx.createRadialGradient(bx - 2, by - 2, 0, bx, by, disc * 0.07);
    bead.addColorStop(0, "#fbe7a6");
    bead.addColorStop(1, "#b5822a");
    ctx.fillStyle = bead;
    ctx.beginPath();
    ctx.arc(bx, by, disc * 0.065, 0, Math.PI * 2);
    ctx.fill();
  }

  // The disc: polished gold, bright upper left falling to bronze at the rim.
  const face = ctx.createRadialGradient(cx - disc * 0.3, cy - disc * 0.35, disc * 0.1, cx, cy, disc);
  face.addColorStop(0, "#fbe39a");
  face.addColorStop(0.55, "#e2b24a");
  face.addColorStop(1, "#9c6b1c");
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, disc * 0.98, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(80, 45, 8, 0.7)";
  ctx.lineWidth = width * 0.006;
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

export type HangingCloth = { mesh: THREE.Mesh; update: (seconds: number) => void };

/**
 * `a` and `b` are the two knots, `out` the horizontal direction the wind blows the cloth towards
 * and `length` how long the cloth is along that way.
 */
export const createHangingCloth = ({
  a,
  b,
  out,
  length,
}: {
  a: THREE.Vector3;
  b: THREE.Vector3;
  out: THREE.Vector3;
  length: number;
}): HangingCloth => {
  const count = COLUMNS * ROWS;
  const index = (c: number, r: number) => r * COLUMNS + c;
  const dir = out.clone().setY(0).normalize();
  const across = new THREE.Vector3().subVectors(b, a);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const gap = across.length();
  across.normalize();
  const restAlong = length / (ROWS - 1);
  const rowWidth = (r: number) => gap * SLACK * widthAt(r / (ROWS - 1));
  // Rest length of the last row of springs in each column: the uneven cut of the free end.
  const lastAlong = (c: number) => restAlong * Math.max(0.15, 1 + endCut(c / (COLUMNS - 1)));
  const alongRest = (c: number, r: number) => (r === ROWS - 2 ? lastAlong(c) : restAlong);

  // Particles, laid out flat streaming outwards from the knots to start with.
  const pos = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const p = new THREE.Vector3();
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLUMNS; c++) {
      const u = c / (COLUMNS - 1);
      // The knot row spans exactly between the knots; further rows take the cloth's own width.
      const w = r === 0 ? gap : rowWidth(r);
      p.copy(mid)
        .addScaledVector(across, (u - 0.5) * w)
        .addScaledVector(dir, (r / (ROWS - 1)) * length);
      p.toArray(pos, index(c, r) * 3);
      // Canvas top is the tied edge (textures are flipped on upload).
      uvs[index(c, r) * 2] = u;
      uvs[index(c, r) * 2 + 1] = 1 - r / (ROWS - 1);
    }
  const prev = pos.slice();
  const pins = [index(0, 0), index(COLUMNS - 1, 0)].map((i) => ({ i, at: pos.slice(i * 3, i * 3 + 3) }));

  // Springs between neighbours and across each cell's diagonals, at their rest lengths.
  const springs: [number, number, number][] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLUMNS; c++) {
      const acrossRest = rowWidth(r) / (COLUMNS - 1);
      if (c < COLUMNS - 1) springs.push([index(c, r), index(c + 1, r), acrossRest]);
      if (r < ROWS - 1) springs.push([index(c, r), index(c, r + 1), alongRest(c, r)]);
      if (c < COLUMNS - 1 && r < ROWS - 1) {
        const cellAcross = (acrossRest + rowWidth(r + 1) / (COLUMNS - 1)) / 2;
        const cellAlong = (alongRest(c, r) + alongRest(c + 1, r)) / 2;
        const diagonal = Math.hypot(cellAcross, cellAlong);
        springs.push([index(c, r), index(c + 1, r + 1), diagonal]);
        springs.push([index(c + 1, r), index(c, r + 1), diagonal]);
      }
    }

  const triangles: number[] = [];
  for (let r = 0; r < ROWS - 1; r++)
    for (let c = 0; c < COLUMNS - 1; c++) {
      const i = index(c, r);
      triangles.push(i, i + COLUMNS, i + 1, i + 1, i + COLUMNS, i + COLUMNS + 1);
    }

  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(pos, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(triangles);

  const force = new Float32Array(count * 3);
  const wind = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  let time = 0;

  const step = () => {
    time += STEP;
    // Gusts: slow swells with quicker flurries on top, swinging the wind a little side to side.
    const gust = 1 + GUST * (0.6 * Math.sin(time * 0.7) + 0.4 * Math.sin(time * 2.3 + 1.7));
    const sway = 0.35 * Math.sin(time * 0.45);
    wind
      .copy(dir)
      .addScaledVector(across, sway)
      .setY(WIND_LIFT)
      .normalize()
      .multiplyScalar(WIND * gust);

    // Wind pushes on each triangle in proportion to how squarely it faces the wind.
    force.fill(0);
    for (let t = 0; t < triangles.length; t += 3) {
      const i0 = triangles[t] * 3;
      const i1 = triangles[t + 1] * 3;
      const i2 = triangles[t + 2] * 3;
      e1.set(pos[i1] - pos[i0], pos[i1 + 1] - pos[i0 + 1], pos[i1 + 2] - pos[i0 + 2]);
      e2.set(pos[i2] - pos[i0], pos[i2 + 1] - pos[i0 + 1], pos[i2 + 2] - pos[i0 + 2]);
      n.crossVectors(e1, e2).normalize();
      // Ripples ride along the cloth so the push isn't uniform.
      const flutter = 0.85 + 0.3 * Math.sin(time * 6 - (triangles[t] / COLUMNS) * 0.6);
      n.multiplyScalar(n.dot(wind) * flutter);
      for (const i of [i0, i1, i2]) {
        force[i] += n.x;
        force[i + 1] += n.y;
        force[i + 2] += n.z;
      }
    }

    // Verlet: carry on moving as last step (less drag), plus gravity and wind.
    const dt2 = STEP * STEP;
    for (let i = 0; i < count * 3; i += 3) {
      for (let k = 0; k < 3; k++) {
        const x = pos[i + k];
        const accel = force[i + k] / 3 - (k === 1 ? GRAVITY : 0);
        pos[i + k] = x + (x - prev[i + k]) * DAMPING + accel * dt2;
        prev[i + k] = x;
      }
    }

    // Pull every spring back to its rest length (stretch only: cloth folds, it doesn't push).
    for (let it = 0; it < ITERATIONS; it++) {
      for (const [i, j, rest] of springs) {
        const a3 = i * 3;
        const b3 = j * 3;
        const dx = pos[b3] - pos[a3];
        const dy = pos[b3 + 1] - pos[a3 + 1];
        const dz = pos[b3 + 2] - pos[a3 + 2];
        const d = Math.hypot(dx, dy, dz);
        if (d <= rest) continue;
        const s = ((d - rest) / d) * 0.5;
        pos[a3] += dx * s;
        pos[a3 + 1] += dy * s;
        pos[a3 + 2] += dz * s;
        pos[b3] -= dx * s;
        pos[b3 + 1] -= dy * s;
        pos[b3 + 2] -= dz * s;
      }
      for (const pin of pins) pos.set(pin.at, pin.i * 3);
    }
  };

  for (let i = 0; i < SETTLE_STEPS; i++) step();

  let last: number | null = null;
  let pending = 0;
  const update = (seconds: number) => {
    pending += last === null ? 0 : Math.min(seconds - last, STEP * MAX_STEPS);
    last = seconds;
    let steps = 0;
    while (pending >= STEP && steps < MAX_STEPS) {
      step();
      pending -= STEP;
      steps++;
    }
    if (steps === 0) return;
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  geometry.computeVertexNormals();

  // Canvas in the cloth's proportions at its middle, so the sun comes out round there.
  const textureHeight = 2048;
  const textureWidth = Math.round((textureHeight * rowWidth((ROWS - 1) / 2)) / length);
  const material = new THREE.MeshLambertMaterial({
    map: sunTexture(textureWidth, textureHeight),
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Vertices move every frame; skip culling against a stale bounding sphere.
  mesh.frustumCulled = false;
  return { mesh, update };
};
