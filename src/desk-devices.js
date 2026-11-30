const keyboardHandle = [18, 32, 6.5];
const mouseHandle = [4, -8, 10];
const lerp = (a, b, amount) => a + (b - a) * amount;

function trackSlope(keys, index, axis) {
  if (index === 0 || index === keys.length - 1) return 0;
  const [before, here, after] = keys.slice(index - 1, index + 2);
  const leftTime = here[0] - before[0], rightTime = after[0] - here[0];
  const left = (here[axis] - before[axis]) / leftTime;
  const right = (after[axis] - here[axis]) / rightTime;
  if (left * right <= 0) return 0;
  const a = 2 * rightTime + leftTime, b = rightTime + 2 * leftTime;
  return (a + b) / (a / left + b / right);
}

function sampleDeviceTrack(keys, seconds) {
  if (seconds <= keys[0][0]) return keys[0].slice(1);
  const next = keys.findIndex(([time]) => time > seconds);
  if (next === -1) return keys.at(-1).slice(1);
  const first = keys[next - 1], last = keys[next], duration = last[0] - first[0];
  const t = (seconds - first[0]) / duration, blend = t * t * (3 - 2 * t);
  return first.slice(1).map((value, i) => {
    const axis = i + 1;
    return lerp(value, last[axis], blend) + duration * (
      t * (1 - t) ** 2 * trackSlope(keys, next - 1, axis) - t ** 2 * (1 - t) * trackSlope(keys, next, axis));
  });
}

function deviceRotation(yaw, pitch, roll) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return ([u, v, w]) => {
    const b = cp * v - sp * w, c = sp * v + cp * w;
    const a = cr * u + sr * c;
    return [cy * a - sy * b, sy * a + cy * b, cr * c - sr * u];
  };
}

function deviceTransform([x, y, clearance, yaw, pitch, roll], footprint) {
  const rotate = deviceRotation(yaw, pitch, roll);
  // While tipping onto the desk, the lowest rim reaches the surface first.
  const height = clearance - Math.min(...footprint.map((vertex) => rotate(vertex)[2]));
  return {
    clearance,
    world(vertex) {
      const [u, v, w] = rotate(vertex);
      return [x + u, y + v, height + w];
    },
  };
}

function roundedRing(width, depth, z, radius, x = 0, y = 0) {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  return corners.flatMap(([dx, dy], corner) => Array.from({ length: 4 }, (_, i) => {
    const angle = (corner + i / 3) * Math.PI / 2;
    return [x + dx * (width / 2 - radius) + radius * Math.cos(angle),
      y + dy * (depth / 2 - radius) + radius * Math.sin(angle), z];
  }));
}

function connectRings(lower, upper, color) {
  return lower.map((point, i) => {
    const j = (i + 1) % lower.length;
    return { points: [point, lower[j], upper[j], upper[i]], color };
  });
}

function makeKeyboardMesh(board, keys, boardHeight, keyHeight) {
  const centerX = board.x + board.width / 2, centerY = board.y + board.height / 2;
  const base = roundedRing(board.width, board.height, 0, 3.7);
  const shoulder = roundedRing(board.width, board.height, 5.6, 3.7);
  const top = roundedRing(board.width - 2, board.height - 2, boardHeight, 3.2);
  const faces = [
    { points: [...base].reverse(), color: "#1e1d20" },
    ...connectRings(base, shoulder, "#2b292c"),
    ...connectRings(shoulder, top, "#45434a"),
    { points: top, color: "#39373b" },
    { points: roundedRing(board.width - 10, board.height - 10, boardHeight + .08, 2.3), color: "#aba69b", order: 1 },
  ];
  for (const key of keys) {
    const x = key.x + key.width / 2 - centerX, y = key.y + key.height / 2 - centerY;
    const amber = key.code === "Escape" || key.code === "Enter";
    const lip = roundedRing(key.width, key.height, boardHeight + .13, .75, x, y);
    const cap = roundedRing(key.width - 2.3, key.height - 1.9, keyHeight, .85, x, y);
    faces.push(...connectRings(lip, cap, amber ? "#c48e42" : "#beb8ae").map((face) => ({ ...face, order: 2 })));
    faces.push({ points: cap, color: amber ? "#f6bf60" : "#faf8f1", order: 2 });
  }
  return { footprint: base, faces };
}

function mouseDome(x, y) {
  const depth = y / 25;
  const radius2 = (x / (21 - 1.1 * depth)) ** 2 + depth ** 2;
  return 5.25 - 2.75 * depth + 7.55 * Math.max(0, 1 - radius2) ** .79;
}

function mouseRing(radius, ground = false) {
  return Array.from({ length: 40 }, (_, index) => {
    const angle = index * Math.PI * 2 / 40;
    const y = radius * Math.sin(angle) * 25;
    const x = radius * Math.cos(angle) * (21 - 1.1 * y / 25);
    return [x, y, ground ? 0 : mouseDome(x, y)];
  });
}

function wheelRing(rx, ry, lift) {
  return Array.from({ length: 16 }, (_, i) => {
    const angle = i * Math.PI / 8, x = rx * Math.cos(angle), y = 11 + ry * Math.sin(angle);
    return [x, y, mouseDome(x, y) + lift];
  });
}

function makeMouseMesh() {
  const footprint = mouseRing(1, true), rim = mouseRing(1);
  const faces = [
    { points: [...footprint].reverse(), color: "#847d74" },
    ...connectRings(footprint, rim, "#aba397"),
  ];
  let outside = rim;
  for (const radius of [.94, .84, .70, .54, .37, .18]) {
    const inside = mouseRing(radius);
    faces.push(...connectRings(outside, inside, "#f7f3e9"));
    outside = inside;
  }
  faces.push({ points: outside, color: "#f7f3e9" });
  for (let y = -22; y < 21; y += 2) {
    const section = [[-.43, y], [.43, y], [.43, y + 2], [-.43, y + 2]];
    faces.push({ points: section.map(([x, v]) => [x, v, mouseDome(x, v) + .13]), color: "#aaa298", order: 1 });
  }
  faces.push({ points: wheelRing(3.6, 5.7, .25), color: "#71675c", order: 2 });
  faces.push({ points: wheelRing(2.38, 4.40, .75), color: "#dfb36d", order: 3 });
  return { footprint, faces };
}

function normalOf(points) {
  const [o, p, q] = points;
  const x = p.map((v, i) => v - o[i]), y = q.map((v, i) => v - o[i]);
  const normal = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  const length = Math.hypot(...normal) || 1;
  return normal.map((v) => v / length);
}

function clipPlane(points, axis, split, front) {
  const sign = front ? 1 : -1;
  const clipped = [];
  let before = points.at(-1), insideBefore = sign * (before[axis] - split) >= 0;
  for (const point of points) {
    const inside = sign * (point[axis] - split) >= 0;
    if (inside !== insideBefore) {
      const ratio = (split - before[axis]) / (point[axis] - before[axis]);
      clipped.push(point.map((value, i) => lerp(before[i], value, ratio)));
    }
    if (inside) clipped.push(point);
    before = point;
    insideBefore = inside;
  }
  return clipped;
}

function shadeFace(hex, normal) {
  const illumination = .88 + .14 * (normal[2] - .26 * normal[0] + .32 * normal[1]);
  const color = parseInt(hex.slice(1), 16);
  const shades = [16, 8, 0].map((shift) => Math.min(255, Math.round((color >> shift & 255) * illumination)));
  return `rgb(${shades.join(",")})`;
}

function buildDeviceFrame(mesh, transform, handle, split, project, camera) {
  const layers = [[], []];
  const transformed = new Map();
  const toWorld = (point) => {
    if (!transformed.has(point)) transformed.set(point, transform.world(point));
    return transformed.get(point);
  };
  for (const face of mesh.faces) {
    const vertices = face.points.map(toWorld);
    const normal = normalOf(vertices);
    if (normal.reduce((dot, n, i) => dot + n * (camera[i] - vertices[0][i]), 0) <= .001) continue;
    const tint = shadeFace(face.color, normal);
    for (const front of [0, 1]) {
      const clipped = clipPlane(vertices, 1, split, front);
      if (clipped.length < 3) continue;
      const depth = clipped.reduce((sum, vertex) => sum + vertex[1], 0) / clipped.length;
      layers[front].push({ order: face.order ?? 0, depth, tint, points: clipped.map((vertex) => project(...vertex)) });
    }
  }
  for (const faces of layers) faces.sort((a, b) => a.order - b.order || a.depth - b.depth);
  const ground = mesh.footprint.map((point) => {
    const [x, y] = toWorld(point);
    return project(x, y);
  });
  return { grip: project(...transform.world(handle)), layers, ground, clearance: transform.clearance };
}

function paintDeviceLayer(ctx, frame, front) {
  for (const { points, tint } of frame.layers[front ? 1 : 0]) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const { x, y } of points.slice(1)) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.lineWidth = .31;
    ctx.strokeStyle = tint;
    ctx.stroke();
  }
}

function deviceContactShadow(ctx, frame, amount, drawGroundShadow) {
  if (amount <= 0) return;
  const x = frame.ground.map((point) => point.x), y = frame.ground.map((point) => point.y);
  const left = Math.min(...x), right = Math.max(...x), far = Math.min(...y), near = Math.max(...y);
  const softness = Math.min(1, frame.clearance / 54);
  drawGroundShadow(ctx, (left + right) / 2 + 4 * softness, lerp(far, near, .62) + 5 * softness,
    (right - left) * .54 + 6 * softness, Math.max(4, (near - far) * .29) + 7 * softness,
    amount * lerp(.25, .075, softness));
}

export function createDeskDevices({ board, keys, boardHeight, keyHeight, project, camera, mouseRest, drawGroundShadow }) {
  const keyboardRest = { x: board.x + board.width / 2, y: board.y + board.height / 2 };
  const keyboardMotion = [
    // Seconds, table x and y, clearance above the tabletop, yaw, pitch, and roll.
    [1.59, 249, 214, 18, -1.61, .94, .35],
    [1.78, 286, 257, 33, -1.47, .88, .42],
    [1.99, 319, 323, 40, -1.12, .53, .25],
    [2.17, 298, 352, 15, -.64, .35, .23],
    [2.34, 260, 367, 0, -.075, .065, .034],
    [2.43, keyboardRest.x, keyboardRest.y, 0, 0, 0, 0],
  ];

  const mouseMotion = [
    [2.46, 180, 288, 56, .59, .45, -.34],
    [2.63, 156, 306, 57, .72, .53, -.42],
    [2.78, 118, 330, 44, .52, .39, -.33],
    [2.97, 88, 346, 8, .20, .17, -.12],
    [3.08, mouseRest.x + 1, mouseRest.y, 0, .028, .048, -.019],
    [3.16, mouseRest.x, mouseRest.y, 0, 0, 0, 0],
  ];
  const keyboardMesh = makeKeyboardMesh(board, keys, boardHeight, keyHeight);
  const mouseMesh = makeMouseMesh();
  return {
    keyboard(seconds, depth) {
      const transform = deviceTransform(sampleDeviceTrack(keyboardMotion, seconds), keyboardMesh.footprint);
      return buildDeviceFrame(keyboardMesh, transform, keyboardHandle, depth, project, camera);
    },
    mouse(seconds, depth) {
      const transform = deviceTransform(sampleDeviceTrack(mouseMotion, seconds), mouseMesh.footprint);
      return buildDeviceFrame(mouseMesh, transform, mouseHandle, depth, project, camera);
    },
    paint: paintDeviceLayer,
    shadow(ctx, frame, amount) {
      deviceContactShadow(ctx, frame, amount, drawGroundShadow);
    },
  };
}
