const cranberry = "#C73448";
const cream = "#FFF0D8";
const outline = "#6E2535";
const tilt = -8 * Math.PI / 180;

export function drawChristmasHat(context, [x, y], profile) {
  const halfWidth = 22 - 5 * profile;
  const widthScale = halfWidth / 22;
  const foldX = -18 * widthScale;
  const foldY = -14;
  const pompomRadius = 5.5;

  const crown = new Path2D();
  crown.moveTo(-19 * widthScale, -3);
  crown.bezierCurveTo(-15 * widthScale, -9, -10 * widthScale, -12, -7 * widthScale, -13);
  crown.quadraticCurveTo(-13 * widthScale, -12, foldX, foldY);
  crown.bezierCurveTo(-13 * widthScale, -16, -7 * widthScale, -22, 3 * widthScale, -22);
  crown.bezierCurveTo(13 * widthScale, -22, 17 * widthScale, -13, 19 * widthScale, -3);
  crown.closePath();

  const trim = new Path2D();
  trim.moveTo(-halfWidth + 4, -4);
  trim.arcTo(halfWidth, -4, halfWidth, 5, 4);
  trim.arcTo(halfWidth, 5, -halfWidth, 5, 4);
  trim.arcTo(-halfWidth, 5, -halfWidth, -4, 4);
  trim.arcTo(-halfWidth, -4, halfWidth, -4, 4);
  trim.closePath();
  trim.moveTo(foldX + pompomRadius, foldY);
  trim.arc(foldX, foldY, pompomRadius, 0, 2 * Math.PI);

  context.save();
  context.translate(x, y);
  context.rotate(tilt);
  context.lineJoin = "round";
  context.lineWidth = 1.25;
  context.strokeStyle = outline;
  context.fillStyle = cranberry;
  context.fill(crown);
  context.stroke(crown);
  context.fillStyle = cream;
  context.fill(trim);
  context.stroke(trim);
  context.restore();
}
