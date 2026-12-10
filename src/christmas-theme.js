const cranberry = "#C73448";
const cream = "#FFF0D8";
const outline = "#6E2535";
const tilt = -8 * Math.PI / 180;
const gold = "#FFD381";
const pine = "#315B49";
const pineEdge = "#214438";

export const christmasGiftBounds = { x: 389, y: 296, width: 103, height: 97 };
export const workshopCordEnd = { x: 374, y: 320 };

export function createWorkshopMotion() {
  let target;
  let progress = 0;
  let origin = 0;
  let startedAt = 0;

  function sample(now) {
    if (target === undefined || progress === target) return progress;
    const elapsed = now - startedAt;
    progress = target === 1
      ? Math.min(1, Math.max(progress, origin + elapsed / 1280))
      : Math.max(0, Math.min(progress, origin - elapsed / 560));
    return progress;
  }

  return {
    get running() { return target !== undefined && progress !== target; },
    sample,
    set(enabled, now, instant) {
      const next = enabled ? 1 : 0;
      if (target === undefined || instant) progress = next;
      else if (target !== next) {
        origin = progress;
        startedAt = now;
      }
      target = next;
    },
  };
}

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

function paint(context, path, fill, edge, width = 1.7) {
  context.fillStyle = fill;
  context.fill(path);
  if (edge) {
    context.strokeStyle = edge;
    context.lineWidth = width;
    context.stroke(path);
  }
}

function line(context, path, color, width) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke(path);
}

function oval(context, x, y, rx, ry, color) {
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  context.fillStyle = color;
  context.fill();
}

function shade(context, x, y, width, height) {
  context.save();
  context.translate(x, y);
  context.scale(width, height);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, "rgba(48,32,28,.24)");
  gradient.addColorStop(1, "rgba(48,32,28,0)");
  oval(context, 0, 0, 1, 1, gradient);
  context.restore();
}

const planter = new Path2D("M73 284 Q96 280 118 285 L112 316 Q96 322 80 316 Z");
const planterRim = new Path2D("M71 284 Q95 279 120 283 L119 291 Q95 297 74 291 Z");
const treeToDesk = new Path2D("M135 278 C149 311 115 324 117 351 Q117 379 135 391");
const pineBoughs = [
  new Path2D("M98 198 Q80 241 41 286 Q51 295 71 290 Q81 298 97 291 Q111 300 123 289 Q142 294 154 285 Q124 258 98 198 Z"),
  new Path2D("M96 161 Q76 206 51 239 Q62 246 77 241 Q87 251 100 243 Q113 250 124 240 Q138 244 144 238 Q118 211 96 161 Z"),
  new Path2D("M96 122 Q79 155 59 189 Q68 196 78 190 Q88 198 98 192 Q108 199 120 190 Q131 194 134 188 Q112 157 96 122 Z"),
];
const lightCord = new Path2D("M74 179 Q99 189 121 195 M69 224 Q97 239 127 233 M60 268 Q94 287 135 278");
const treeLights = [[94, 281], [120, 235], [77, 230], [117, 197], [86, 185]];
const treeStar = new Path2D("M96 103 L100 112 L110 113 L103 120 L104 130 L96 125 L87 130 L89 120 L82 113 L92 112 Z");
const treeStarFold = new Path2D("M96 107 L96 119 L87 115");

export function drawChristmasTree(context, progress = 1, gift = 0) {
  shade(context, 96, 318, 41, 8);
  line(context, treeToDesk, pineEdge, 3.8);
  line(context, treeToDesk, "#8B8761", 1.45);
  paint(context, planter, "#B48A62", "#73523B");
  paint(context, planterRim, "#D7AD7B", "#73523B");
  line(context, new Path2D("M84 305 Q96 309 109 305"), "#9C724F", 2);

  const foliage = context.createLinearGradient(51, 171, 148, 282);
  foliage.addColorStop(0, "#64846A");
  foliage.addColorStop(.52, pine);
  foliage.addColorStop(1, "#294A3B");
  for (const bough of pineBoughs) paint(context, bough, foliage, pineEdge, 2.1);
  line(context, lightCord, "#B18C52", 1.7);
  for (const [index, [x, y]] of treeLights.entries()) {
    drawWarmLight(context, x, y, lightLevel(progress, .48 + index * .045), giftGlow(gift, .48 + index * .045));
  }
  const starLight = lightLevel(progress, .705);
  if (starLight < 1) paint(context, treeStar, "#9A8868", "#8C5D35", 1.65);
  context.save();
  context.globalAlpha *= starLight;
  paint(context, treeStar, gold, "#8C5D35", 1.65);
  line(context, treeStarFold, "#FFF2C8", 1.5);
  context.restore();
  if (starLight > 0) drawGlow(context, 96, 117, 25, starLight * (.36 + .24 * giftGlow(gift, .705)));
}

function lightLevel(progress, start) {
  return ease((progress - start) / .04);
}

function giftGlow(progress, start) {
  return lightLevel(progress, start) * (1 - lightLevel(progress, start + .08));
}

function drawGlow(context, x, y, radius, strength) {
  if (strength <= 0) return;
  const glow = context.createRadialGradient(x, y, 2, x, y, radius);
  glow.addColorStop(0, `rgba(255,195,97,${strength})`);
  glow.addColorStop(1, "rgba(255,195,97,0)");
  oval(context, x, y, radius, radius, glow);
}

function drawWarmLight(context, x, y, power, replay) {
  drawGlow(context, x, y, 14 + 7 * replay, power * (.46 + .21 * replay));
  oval(context, x, y, 5.3, 6, "#644433");
  if (power < 1) oval(context, x, y, 4, 4.6, "#857354");
  context.save();
  context.globalAlpha *= power;
  oval(context, x, y, 4, 4.6, gold);
  oval(context, x - 1, y - 1.3, 1.45, 1.7, cream);
  context.restore();
}

const deskGarland = new Path2D("M134 391 C159 398 185 388 215 390 S269 401 302 395 S353 395 375 392 Q389 390 402 382");
const deskLights = [[376, 394], [321, 396], [267, 400], [207, 392], [153, 395]];
const pineSprig = new Path2D("M-22 0 Q-14 -2 -23 -9 L-7 -5 L-10 -10 Q0 -8 8 -3 L6 -8 Q21 -5 24 0 Q13 6 2 7 L4 3 L-13 9 L-11 4 Z");
const sprigStem = new Path2D("M-15 0 Q2 2 17 0");

export function drawChristmasGarland(context, progress, gift = 0) {
  line(context, deskGarland, pineEdge, 4.6);
  line(context, deskGarland, "#AA8956", 1.5);
  for (const [x, y, lean] of [[164, 392, -.10], [239, 394, .10], [332, 393, -.12]]) {
    context.save();
    context.translate(x, y);
    context.rotate(lean);
    paint(context, pineSprig, pine, pineEdge, 1.45);
    line(context, sprigStem, "#819468", 1.35);
    context.restore();
  }
  for (const [index, [x, y]] of deskLights.entries()) {
    drawWarmLight(context, x, y, lightLevel(progress, .34 + index * .031), giftGlow(gift, .29 + index * .032));
  }
}

const pullCord = new Path2D("M376 394 C401 378 397 361 381 348 Q369 337 374 320");

function drawWorkshopCord(context, progress, gift) {
  const { x, y } = workshopCordEnd;
  const contact = Math.max(giftGlow(progress, .31), giftGlow(gift, .28));
  line(context, pullCord, "#69583F", 3.5);
  line(context, pullCord, "#C69F62", 1.65);
  drawGlow(context, x, y, 15, .6 * contact);
  oval(context, x, y, 4.1, 5, "#79553B");
  oval(context, x, y, 2.7, 3.7, "#C69F62");
  withOpacity(context, contact, () => oval(context, x, y, 2.7, 3.7, gold));
}

const candyCane = new Path2D("M0 347 C-1 330 12 328 11 345 L7 389");
const candyFace = new Path2D("M-4.5 347 C-5.5 323 19 323 15.5 346 L11.5 389 Q7 398 2.5 389 L6.5 344 C7.5 337 3.5 337 4.5 347 Q0 356 -4.5 347 Z");
const candyStripes = new Path2D("M-3 333 L4 341 M7 339 L17 342 M5 352 L16 357 M2 364 L15 371 M0 379 L13 386");
const boxSide = new Path2D("M81 10 L105 -5 L102 53 Q101 57 98 59 L79 70 Z");
const boxFront = new Path2D("M3 5 L82 12 L80 68 Q80 71 77 71 L7 65 Q3 65 3 61 Z");
const boxOpening = new Path2D("M3 5 L24 -9 L105 -5 L82 12 Z");
const boxInside = new Path2D("M14 3 L27 -5 L96 -3 L80 8 Z");
const ribbon = new Path2D("M33 8 L49 9 L48 68 L32 67 Z");
const tag = new Path2D("M0 1 L11 -3 L21 4 L20 23 Q20 26 17 26 L3 26 Q0 26 0 23 Z");
const lidTop = new Path2D("M0 0 L23 -13 L107 -9 L85 8 Z");
const lidFront = new Path2D("M0 0 L85 8 L85 21 L1 14 Z");
const lidSide = new Path2D("M85 8 L107 -9 L107 4 L85 21 Z");
const lidRibbon = new Path2D("M32 3 L53 -11 L68 -11 L47 4 L47 18 L32 17 Z");
const bow = new Path2D("M43 1 C29 0 17 -14 24 -21 C30 -27 42 -19 46 -8 C52 -21 66 -25 71 -18 C76 -9 61 1 49 1 Z");
const bowLoops = new Path2D("M43 -4 Q34 -15 29 -17 M50 -4 Q57 -15 66 -16");
const bowTails = new Path2D("M43 -3 Q36 1 27 8 L37 7 L39 13 L47 2 L54 11 L58 6 L65 7 Q56 0 49 -4 Z");
const bowKnot = new Path2D("M41 -8 Q46 -10 51 -7 L51 0 Q45 4 40 -1 Z");

const cookie = new Path2D("M-24 -4 Q-24 -12 -20 -16 L-22 -33 Q-21 -39 -16 -35 L-6 -26 Q0 -28 7 -26 L17 -35 Q23 -38 23 -32 L20 -16 Q24 -12 24 -4 Q24 10 12 13 L13 23 L-13 23 L-12 13 Q-24 10 -24 -4 Z");
const icing = new Path2D("M-20 -4 Q-20 -10 -16 -15 L-18 -32 L-7 -22 Q0 -24 8 -22 L19 -32 L16 -15 Q20 -10 20 -4 Q20 6 9 10 L10 18 M-10 18 L-9 10 Q-20 6 -20 -4 Z");
const cookieMouth = new Path2D("M-2 -4 L0 -2 L2 -4 M0 -2 L0 1 Q-3 4 -6 1 M0 1 Q3 4 6 1");
const cookieWhiskers = new Path2D("M-16 -2 L-11 -1 M-16 2 L-12 2 M11 -1 L16 -2 M12 2 L16 2");
const foldedStar = new Path2D("M0 -38 L10 -13 L33 -11 L16 6 L21 31 L0 19 L-21 31 L-17 6 L-33 -11 L-10 -13 Z");
const starFolds = [
  [new Path2D("M0 -38 L10 -13 L0 0 Z"), "#DCF4E7"],
  [new Path2D("M33 -11 L16 6 L0 0 Z"), "#438C96"],
  [new Path2D("M21 31 L0 19 L0 0 Z"), "#47788C"],
  [new Path2D("M-21 31 L-17 6 L0 0 Z"), "#B7E0D8"],
  [new Path2D("M-33 -11 L-10 -13 L0 0 Z"), "#468D99"],
];

function drawCandyCane(context) {
  context.save();
  context.translate(493, 0);
  shade(context, 5, 390, 15, 4);
  line(context, candyCane, outline, 12);
  line(context, candyCane, cream, 9);
  context.clip(candyFace);
  line(context, candyStripes, cranberry, 4.1);
  context.restore();
}

function drawPawTag(context) {
  line(context, new Path2D("M22 10 Q25 17 18 22 M15 61 Q25 54 18 42"), "#73473F", 2.2);
  context.save();
  context.translate(10, 19);
  context.rotate(.13);
  paint(context, tag, "#F0D49B", "#A76843", 1.4);
  oval(context, 9, 2, 1.5, 1.4, "#8C5941");
  oval(context, 10, 17, 4, 2.8, "#784B3B");
  for (const [x, y] of [[5.9, 12.9], [10, 10.9], [14.1, 12.9]]) {
    oval(context, x, y, 1.7, 1.9, "#784B3B");
  }
  context.restore();
}

function drawGingerbreadCat(context, rise, progress) {
  context.save();
  context.beginPath();
  context.rect(10, -88, 66, 102);
  context.clip();
  context.translate(44, 39 - 50 * rise);
  context.rotate(.07 * (1 - rise) - .075);
  paint(context, cookie, "#B66A3F", "#70402A", 2.4);
  const glow = ease((progress - .28) / .23) * (1 - ease((progress - .57) / .31));
  context.save();
  context.globalAlpha *= glow;
  line(context, icing, "#ECA660", 5);
  context.restore();
  line(context, icing, cream, 2.1);
  line(context, cookieMouth, cream, 1.65);
  line(context, cookieWhiskers, cream, 1.5);
  oval(context, -9, -7, 2, 2.5, cream);
  oval(context, 9, -7, 2, 2.5, cream);
  context.restore();
}

function drawFoldedStar(context, rise) {
  context.save();
  context.beginPath();
  context.rect(8, -88, 73, 102);
  context.clip();
  context.translate(44, 39 - 54 * rise);
  context.rotate(.10);
  paint(context, foldedStar, "#7BC4C4");
  for (const [fold, color] of starFolds) paint(context, fold, color);
  line(context, foldedStar, "#244C5F", 2.5);
  context.restore();
}

function drawGiftLid(context, lift) {
  context.save();
  context.translate(105 + lift * 3, -6 - lift * 3);
  context.rotate(1.08 * lift);
  context.translate(-105, 6);
  paint(context, lidTop, "#E6585D", outline);
  paint(context, lidFront, cranberry, outline);
  paint(context, lidSide, "#AE2F45", outline);
  paint(context, lidRibbon, "#F6CD84", "#C89756", 1.25);
  paint(context, bowTails, "#DF9F55", outline, 1.35);
  paint(context, bow, gold, outline, 1.6);
  line(context, bowLoops, "#BA743C", 1.6);
  paint(context, bowKnot, "#FFE1A5", "#A6693A", 1.45);
  context.restore();
}

function ease(progress) {
  const amount = Math.max(0, Math.min(1, progress));
  return amount * amount * (3 - 2 * amount);
}

export function drawChristmasGift(context, progress, keepsake = "gingerbread") {
  shade(context, 438, 392, 62, 9);
  drawCandyCane(context);
  context.save();
  context.translate(387, 322);
  paint(context, boxOpening, "#B24B4C", outline);
  paint(context, boxInside, "#542831");
  const rise = ease((progress - .17) / .65);
  if (rise > 0) {
    if (keepsake === "star") drawFoldedStar(context, rise);
    else drawGingerbreadCat(context, rise, progress);
  }
  paint(context, boxSide, "#9F293F", outline);
  const paper = context.createLinearGradient(3, 6, 63, 70);
  paper.addColorStop(0, "#DC5559");
  paper.addColorStop(1, cranberry);
  paint(context, boxFront, paper, outline);
  paint(context, ribbon, "#F2C378", "#AE6943", 1.2);
  line(context, new Path2D("M36 17 L35 63"), "#FFE0A6", 1.45);
  drawPawTag(context);
  drawGiftLid(context, ease(progress / .65));
  context.restore();
}

function withOpacity(context, opacity, draw) {
  if (opacity <= 0) return;
  if (opacity === 1) {
    draw();
    return;
  }
  context.save();
  context.globalAlpha *= opacity;
  draw();
  context.restore();
}

export function workshopHeadwear(progress) {
  const opacity = ease((progress - .16) / .36);
  if (opacity === 1) return drawChristmasHat;
  if (opacity > 0) return (context, ...args) => withOpacity(context, opacity, () => drawChristmasHat(context, ...args));
}

export function drawChristmasWorkshop(context, progress, gift, drawDesk) {
  if (progress === 0) {
    drawDesk();
    return;
  }
  const props = ease((progress - .045) / .22);
  const giftStory = gift?.progress ?? 0;
  withOpacity(context, props, () => {
    drawChristmasTree(context, progress, giftStory);
    drawWorkshopCord(context, progress, giftStory);
  });
  drawDesk(workshopHeadwear(progress));
  withOpacity(context, props, () => drawChristmasGarland(context, progress, giftStory));

  const landing = ease((progress - .735) / .245);
  withOpacity(context, ease((progress - .735) / .14), () => {
    context.save();
    context.translate(0, -37 * (1 - landing));
    drawChristmasGift(context, Math.max(0, (giftStory - .76) / .24), gift?.keepsake);
    context.restore();
  });
}
