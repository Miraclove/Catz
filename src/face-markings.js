// The face atlas runs from cheek to cheek and from brow to chin. Each row
// has head-local depths and matching landmarks on the hand-drawn profile.
const columns = [0, 0.16, 0.28, 0.50, 0.72, 0.84, 1];
const rows = [
  { v: 0, y: -36, gaze: 0, depth: [1, 4, 8, 12, 8, 4, 1],
    side: [[-28, -27], [-22, -33], [-10, -37], [16, -36], [30, -32], [36, -30], [32, -29]] },
  { v: 0.23, y: -18, gaze: 0.5, depth: [2, 8, 14, 20, 14, 8, 2],
    side: [[-42, -9], [-25, -18], [-3, -23], [22, -23], [36, -21], [44, -18], [40, -16]] },
  { v: 0.45, y: 0, gaze: 1, depth: [3, 10, 16, 23, 16, 10, 3],
    side: [[-46, 9], [-23, 8], [14, 8], [29, 6], [36, 8], [46, 7], [41, 9]] },
  { v: 0.65, y: 14, gaze: 1, depth: [3, 11, 19, 24, 19, 11, 3],
    side: [[-49, 26], [-23, 28], [11, 29], [38, 26], [42, 25], [46, 24], [42, 26]] },
  { v: 0.82, y: 20, gaze: 1, depth: [4, 13, 23, 26, 23, 13, 4],
    side: [[-43, 39], [-21, 42], [8, 41], [26, 38], [35, 36], [41, 34], [36, 36]] },
  { v: 1, y: 51, gaze: 0, depth: [5, 9, 13, 18, 13, 9, 5],
    side: [[-34, 47], [-23, 50], [-5, 52], [21, 49], [32, 44], [37, 41], [32, 43]] },
];
const stride = columns.length;
const vertices = rows.flatMap(({ v }) => columns.map((u) => [u, v]));
const triangles = [];
for (let row = 0; row < rows.length - 1; row++) {
  for (let column = 0; column < stride - 1; column++) {
    const top = row * stride + column;
    const bottom = top + stride;
    triangles.push([top, top + 1, bottom], [top + 1, bottom + 1, bottom]);
  }
}

const fallback = {
  mask: [[0.09, 0.52], [0.13, 0.34], [0.22, 0.17], [0.36, 0.09], [0.50, 0.17],
    [0.64, 0.09], [0.78, 0.17], [0.87, 0.34], [0.91, 0.52], [0.86, 0.68],
    [0.74, 0.81], [0.50, 0.76], [0.26, 0.81], [0.14, 0.68]],
  blaze: [[0.50, 0.13], [0.46, 0.23], [0.43, 0.34], [0.45, 0.47], [0.43, 0.56],
    [0.38, 0.68], [0.50, 0.79], [0.62, 0.68], [0.57, 0.56], [0.55, 0.47],
    [0.57, 0.34], [0.54, 0.23]],
  muzzle: [[0.27, 0.72], [0.34, 0.64], [0.42, 0.63], [0.50, 0.67], [0.58, 0.63],
    [0.66, 0.64], [0.73, 0.72], [0.74, 0.82], [0.68, 0.93], [0.57, 0.98],
    [0.43, 0.98], [0.32, 0.93], [0.26, 0.82]],
};
const coatFragments = new WeakMap();
const pigment = {
  mask: { fade: 6.1, edge: 2.8, veil: 0.48, core: 0.61 },
  patch: { fade: 4.5, edge: 2.2, veil: 0.38, core: 1 },
  blaze: { fade: 4.8, edge: 2.0, veil: 0.55, core: 0.78 },
  muzzle: { fade: 6.3, edge: 2.6, veil: 0.6, core: 0.64 },
};

export function hasFaceMarkings(coat) {
  return Boolean(coat.faceMask || coat.muzzle || coat.blaze || coat.faceMarkings?.length);
}

export function fillFurMarking(context, path, color, feather = 2.5) {
  const transform = context.getTransform();
  const offset = context.canvas.width + 16;
  context.save();
  // Paint the blurred color in place while keeping the opaque source path
  // outside the canvas. The caller's silhouette clip still applies.
  context.setTransform(transform.a, transform.b, transform.c, transform.d, transform.e - offset, transform.f);
  context.shadowColor = color;
  context.shadowBlur = 2 * feather * Math.hypot(transform.a, transform.b);
  context.shadowOffsetX = offset;
  context.shadowOffsetY = 0;
  context.fillStyle = color;
  context.fill(path);
  context.restore();
}

function area(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function clipPolygon(polygon, triangle) {
  for (let edge = 0; edge < 3 && polygon.length; edge++) {
    const a = triangle[edge];
    const b = triangle[(edge + 1) % 3];
    const clipped = [];
    let previous = polygon.at(-1);
    let from = area(a, b, previous);
    for (const current of polygon) {
      const to = area(a, b, current);
      if ((from >= 0) !== (to >= 0)) {
        const amount = from / (from - to);
        clipped.push([
          previous[0] + (current[0] - previous[0]) * amount,
          previous[1] + (current[1] - previous[1]) * amount,
        ]);
      }
      if (to >= 0) clipped.push(current);
      previous = current;
      from = to;
    }
    polygon = clipped;
  }
  return polygon;
}

function roundCorners(points) {
  const toward = ([x, y], [otherX, otherY]) => [x * 0.77 + otherX * 0.23, y * 0.77 + otherY * 0.23];
  return points.flatMap((point, index) => [
    toward(point, points.at(index - 1)),
    toward(point, points[(index + 1) % points.length]),
  ]);
}

function furOutline(points, kind) {
  const smoothed = roundCorners(roundCorners(points));
  if (kind === "blaze") return smoothed;
  // Short clumps follow the cheek outward and the muzzle downward. Keeping
  // them in the face atlas lets the same clumps follow the moving head.
  return smoothed.flatMap(([u, v], index) => {
    const [nextU, nextV] = smoothed[(index + 1) % smoothed.length];
    const width = Math.hypot(nextU - u, nextV - v);
    const tuft = Math.min(width * 0.42, 0.019) * (0.55 + 0.45 * Math.sin(index * 2.4));
    return [[u, v], [(u + nextU) / 2 + (u - 0.5) * tuft, (v + nextV) / 2 + tuft]];
  });
}

function compileLayers(coat, mirror) {
  const colors = {
    mask: coat.faceMask || (!coat.faceMarkings && (coat.muzzle || coat.blaze) && coat.point),
    blaze: coat.blaze && (coat.muzzle || "#fffdf8"),
    muzzle: coat.muzzle,
  };
  const markings = coat.faceMarkings || [];
  const layers = [];
  for (const kind of ["mask", "patch", "blaze", "muzzle"]) {
    const authored = markings.filter((marking) => marking.kind === kind);
    const shapes = !authored.length && colors[kind]
      ? [{ color: colors[kind], points: fallback[kind] }]
      : authored;
    for (const shape of shapes) {
      const rounded = furOutline(shape.points, kind);
      const polygon = mirror ? rounded.map(([u, v]) => [1 - u, v]) : rounded;
      const fragments = [];
      for (const indices of triangles) {
        const triangle = indices.map((index) => vertices[index]);
        const clipped = clipPolygon(polygon, triangle);
        if (clipped.length < 3) continue;
        const [a, b, c] = triangle;
        const total = area(a, b, c);
        const weights = clipped.map((point) => [
          area(point, b, c) / total,
          area(a, point, c) / total,
          area(a, b, point) / total,
        ]);
        fragments.push({ indices, weights });
      }
      layers.push({ color: shape.color, fragments, pigment: pigment[kind] });
    }
  }
  return layers;
}

export function drawFaceMarkings(context, head, coat, { project, morph, gazeY, eyes, nose, muzzle, mirror }) {
  let layers = coatFragments.get(coat);
  if (!layers) {
    layers = [compileLayers(coat, false), compileLayers(coat, true)];
    coatFragments.set(coat, layers);
  }
  const projected = rows.flatMap((row) => columns.map((u, column) =>
    morph(project((u - 0.5) * 104, row.y + row.gaze * gazeY, row.depth[column]), ...row.side[column])
  ));
  projected[2 * stride + 2] = eyes[0];
  projected[2 * stride + 4] = eyes[1];
  projected[3 * stride + 3] = nose;
  projected[4 * stride + 3] = muzzle;

  context.save();
  context.clip(head);
  for (const layer of layers[Number(mirror)]) {
    const path = new Path2D();
    for (const { indices, weights } of layer.fragments) {
      const [a, b, c] = indices.map((index) => projected[index]);
      // The outer cheek folds away as the head turns. Paint the front faces
      // of the atlas so far-side patches never bleed onto the near cheek.
      if (area(a, b, c) <= 0) continue;
      weights.forEach(([wa, wb, wc], index) => {
        const x = a[0] * wa + b[0] * wb + c[0] * wc;
        const y = a[1] * wa + b[1] * wb + c[1] * wc;
        if (index === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      });
      path.closePath();
    }
    context.save();
    const opacity = context.globalAlpha;
    const { fade, edge, veil, core } = layer.pigment;
    context.globalAlpha = opacity * veil;
    fillFurMarking(context, path, layer.color, fade);
    context.globalAlpha = opacity * core;
    fillFurMarking(context, path, layer.color, edge);
    context.restore();
  }
  context.restore();
}
