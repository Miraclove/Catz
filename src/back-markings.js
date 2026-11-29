import { fillFurMarking } from "./face-markings.js";

// The atlas runs from rear-view left to right and from the shoulders to the tail root.
// A side view looks slightly down on the spine, exposing a little of the far flank.
const elevation = Math.PI / 7;
const horizon = 0.5 - elevation / Math.PI;
const flankRange = 1 + Math.sin(elevation);

export function flankDepth(u) {
  return (1 - Math.cos((u - 0.5) * Math.PI + elevation)) / flankRange;
}

function visibleFlank(points) {
  const visible = [];
  let previous = points.at(-1);
  for (const current of points) {
    if ((previous[0] < horizon) !== (current[0] < horizon)) {
      const t = (horizon - previous[0]) / (current[0] - previous[0]);
      visible.push([horizon, previous[1] + t * (current[1] - previous[1])]);
    }
    if (current[0] >= horizon) visible.push(current);
    previous = current;
  }
  return visible;
}

export function drawBackMarkings(context, markings, torso, project, heading = 0) {
  if (!markings?.length) return;
  context.save();
  context.clip(torso);
  for (const marking of markings.slice(0, 8)) {
    if (!/^#[a-f\d]{6}$/i.test(marking?.color) || !Array.isArray(marking.points)) continue;
    if (marking.points.length < 3 || marking.points.length > 24) continue;
    if (!marking.points.every(point => Array.isArray(point) && point.length === 2 &&
      point.every(value => Number.isFinite(value) && value >= 0 && value <= 1))) continue;
    const oriented = heading < 0 ? marking.points.map(([u, v]) => [1 - u, v]) : marking.points;
    const contour = heading ? visibleFlank(oriented) : oriented;
    if (contour.length < 3) continue;
    const path = new Path2D();
    let previous = contour.at(-1);
    path.moveTo(...project(...previous));
    for (const point of contour) {
      const du = point[0] - previous[0], dv = point[1] - previous[1];
      // Subdivide in the atlas so long edges follow the curved spine and flank.
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(du), Math.abs(dv)) * 14));
      for (let step = 1; step <= steps; step++) {
        path.lineTo(...project(previous[0] + du * step / steps, previous[1] + dv * step / steps));
      }
      previous = point;
    }
    path.closePath();
    fillFurMarking(context, path, marking.color, 1.6);
  }
  context.restore();
}
