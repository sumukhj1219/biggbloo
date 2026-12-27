// Geometry helpers. All coordinates are pixels of the reference, which is also the SVG's viewBox.

// Rounded polygon as a list of points, so that outlines can be combined.
export function rounded(corners, radius, steps = 8) {
  const points = [];
  corners.forEach((corner, i) => {
    const before = corners[(i + corners.length - 1) % corners.length];
    const after = corners[(i + 1) % corners.length];
    const r = Array.isArray(radius) ? radius[i] : radius;
    const toward = ([x, y]) => {
      const length = Math.hypot(x - corner[0], y - corner[1]);
      return [(x - corner[0]) / length, (y - corner[1]) / length];
    };
    const a = toward(before);
    const b = toward(after);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      // Cubic curve whose handles reach 55% of the way to the corner, close to a circular arc
      const near = r * ((1 - t) ** 3 + 3 * (1 - t) ** 2 * t * .45);
      const far = r * (t ** 3 + 3 * (1 - t) * t ** 2 * .45);
      points.push([corner[0] + a[0] * near + b[0] * far, corner[1] + a[1] * near + b[1] * far]);
    }
  });
  return points;
}

export const shift = (points, [dx, dy]) => points.map(([x, y]) => [x + dx, y + dy]);

// Convex hull: the silhouette of a solid is the hull of its front and back outlines.
export function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export const path = (points, close = true) =>
  `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}${close ? 'Z' : ''}`;

// Smooth curve through the given points (Catmull-Rom), as a dense list of points.
export function curve(through, steps = 9) {
  const out = [];
  for (let i = 0; i < through.length - 1; i++) {
    const [p0, p1, p2, p3] = [through[i - 1] ?? through[i], through[i], through[i + 1], through[i + 2] ?? through[i + 1]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([0, 1].map((k) => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t
        + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
        + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3)));
    }
  }
  out.push(through.at(-1));
  return out;
}

// The same curve moved sideways, for the two strands of the cord.
export const beside = (points, distance) => points.map(([x, y], i) => {
  const [ax, ay] = points[Math.max(0, i - 1)];
  const [bx, by] = points[Math.min(points.length - 1, i + 1)];
  const length = Math.hypot(bx - ax, by - ay) || 1;
  return [x - (by - ay) / length * distance, y + (bx - ax) / length * distance];
});
