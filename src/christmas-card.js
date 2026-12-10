import { t as translate } from "./i18n.js";

export const builtInCatNames = {
  black: "Black Cat",
  siamese: "Siamese",
  huangzongzi: "Orange Tabby",
  ragdoll: "Ragdoll",
};

const green = "#153B35";
const cream = "#FFF3DA";
const gold = "#CDA659";
const red = "#983E43";
const serif = 'Georgia, "Noto Serif CJK SC", "Songti SC", "SimSun", serif';
const sans = '"Avenir Next", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';
const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
  : null;
const wordSegmenter = segmenter && new Intl.Segmenter(undefined, { granularity: "word" });

function* graphemes(text) {
  if (!segmenter) {
    yield* text;
    return;
  }
  for (const { segment } of segmenter.segment(text)) yield segment;
}

export function limitCardText(text, maxLength) {
  let value = "";
  let length = 0;
  for (const character of graphemes(text)) {
    if (length === maxLength) break;
    value += character;
    length++;
  }
  return { value, length };
}

function words(paragraph) {
  if (!wordSegmenter) return paragraph.match(/\S+|\s+/gu) ?? [];
  const parts = [];
  for (const { segment } of wordSegmenter.segment(paragraph)) {
    if (parts.length && /^[\p{Pe}\p{Pf}.!?,:;、。，！？：；]/u.test(segment)) {
      parts[parts.length - 1] += segment;
    } else {
      parts.push(segment);
    }
  }
  return parts;
}

function wrapText(context, paragraphs, width) {
  const lines = [];
  for (const paragraph of paragraphs) {
    let line = "";
    for (const token of paragraph) {
      if (context.measureText(line + token).width <= width) {
        line += token;
        continue;
      }
      if (line.trimEnd()) lines.push(line.trimEnd());
      line = token.trimStart();
      if (context.measureText(line).width <= width) continue;

      line = "";
      for (const character of graphemes(token)) {
        if (line && context.measureText(line + character).width > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function drawTextBlock(context, text, { x, y, width, height, size, family = serif, weight = 500 }) {
  const paragraphs = text.split("\n");
  if (paragraphs.length > 1) {
    context.font = `${weight} ${size}px ${family}`;
    const widest = Math.max(...paragraphs.map((paragraph) => context.measureText(paragraph).width));
    // Keep short handwritten line breaks when a modest change in size will fit.
    const fitted = Math.floor(size * width / widest);
    if (fitted >= size * .72 && fitted < size) size = fitted;
  }
  const tokens = paragraphs.map(words);
  // Fit the measured lines, including explicit blank lines, inside the print area.
  let lines;
  let lineHeight;
  do {
    context.font = `${weight} ${size}px ${family}`;
    lineHeight = size * 1.34;
    lines = wrapText(context, tokens, width);
    size--;
  } while (lines.length * lineHeight > height && size > 0);

  lines.forEach((line, index) => {
    context.fillText(line, x, y + index * lineHeight, width);
  });
}

function drawPostmark(context) {
  context.strokeStyle = red;
  context.fillStyle = red;
  for (const radius of [45, 39]) {
    context.beginPath();
    context.arc(1098, 112, radius, 0, Math.PI * 2);
    context.stroke();
  }
  for (const [x, y, angle] of [[1080, 104, -.52], [1091, 94, -.15], [1105, 94, .15], [1116, 104, .52]]) {
    context.beginPath();
    context.ellipse(x, y, 5, 8, angle, 0, Math.PI * 2);
    context.fill();
  }
  context.beginPath();
  context.moveTo(1098, 108);
  context.bezierCurveTo(1091, 108, 1090, 114, 1085, 118);
  context.bezierCurveTo(1076, 131, 1090, 134, 1098, 128);
  context.bezierCurveTo(1106, 134, 1120, 131, 1111, 118);
  context.bezierCurveTo(1106, 114, 1105, 108, 1098, 108);
  context.fill();
}

function drawArtwork(context, artwork) {
  context.fillStyle = cream;
  context.fillRect(51, 181, 588, 412);
  context.fillStyle = green;
  context.beginPath();
  for (let x = 64; x < 639; x += 18) {
    for (const y of [181, 593]) {
      context.moveTo(x + 4, y);
      context.arc(x, y, 4, 0, Math.PI * 2);
    }
  }
  for (let y = 194; y < 593; y += 18) {
    for (const x of [51, 639]) {
      context.moveTo(x + 4, y);
      context.arc(x, y, 4, 0, Math.PI * 2);
    }
  }
  context.fill();
  context.strokeStyle = gold;
  context.strokeRect(62, 192, 566, 390);
  // The renderer's paper border, heading and name are above or outside the scene crop.
  context.drawImage(artwork, 180, 174, 840, 580, 67, 196, 556, 384);
}

export function drawWorkshopCard(canvas, artwork, settings, { recipient, greeting }) {
  const context = canvas.getContext("2d");
  context.fillStyle = green;
  context.fillRect(0, 0, 1200, 800);
  context.strokeStyle = gold;
  context.lineWidth = 2;
  context.strokeRect(28, 28, 634, 744);

  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillStyle = cream;
  context.font = `600 75px ${serif}`;
  context.fillText("Catz", 55, 73);
  drawArtwork(context, artwork);
  context.fillStyle = cream;
  drawTextBlock(context, translate("Christmas workshop"), {
    x: 57, y: 631, width: 565, height: 106, size: 42,
  });

  context.fillStyle = cream;
  context.fillRect(690, 0, 510, 800);
  for (let y = -22; y < 822; y += 36) {
    context.fillStyle = (y + 22) % 72 === 0 ? red : gold;
    context.beginPath();
    context.moveTo(1178, y + 11);
    context.lineTo(1200, y);
    context.lineTo(1200, y + 11);
    context.lineTo(1178, y + 22);
    context.fill();
  }
  drawPostmark(context);

  const signed = settings.customCats?.find((cat) => cat?.id === settings.breed)?.name;
  const builtIn = Object.hasOwn(builtInCatNames, settings.breed) ? settings.breed : "black";
  const catName = signed || translate(builtInCatNames[builtIn]);
  const address = recipient.trim();
  context.fillStyle = green;
  if (address) {
    drawTextBlock(context, translate("To {name}", { name: address }), {
      x: 736, y: 190, width: 399, height: 138, size: 55, weight: 600,
    });
  }
  drawTextBlock(context, greeting.trim() ? greeting : translate("Season’s greetings from Catz"), {
    x: 736, y: address ? 340 : 224, width: 399, height: address ? 316 : 432, size: 49,
  });
  context.fillStyle = gold;
  context.fillRect(736, 668, 399, 1);
  context.fillStyle = red;
  drawTextBlock(context, translate("From {name}", { name: catName }), {
    x: 736, y: 696, width: 399, height: 69, size: 30, family: sans,
  });
}
