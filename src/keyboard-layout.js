const letterCodes = (row) => Array.from(row, (letter) => "Key" + letter);
const digits = Array.from("1234567890", (digit) => "Digit" + digit);
const upper = letterCodes("QWERTYUIOP");
const home = letterCodes("ASDFGHJKL");
const lower = letterCodes("ZXCVBNM");
const printableCodes = new Set([
  ...digits, ...upper, ...home, ...lower, "Backquote", "Minus", "Equal", "BracketLeft",
  "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash",
  "IntlBackslash", "IntlYen", "IntlRo", "NumpadComma",
]);

// Display legends for the Catz compact typing block. Manual layouts describe
// representative keycaps. A system snapshot can supply different base legends.
const defaultLabels = {
  ...Object.fromEntries([...digits, ...upper, ...home, ...lower].map((code) => [code, code.at(-1)])),
  Escape: "esc", Backquote: "`", Minus: "-", Equal: "=", Backspace: "⌫", Tab: "⇥",
  BracketLeft: "[", BracketRight: "]", Backslash: "\\", CapsLock: "⇪", Semicolon: ";",
  Quote: "'", Enter: "↵", ShiftLeft: "⇧", ShiftRight: "⇧", Comma: ",", Period: ".", Slash: "/",
  ControlLeft: "ctrl", ControlRight: "ctrl", AltLeft: "⌥", AltRight: "⌥", MetaLeft: "⌘",
  MetaRight: "⌘", Space: "", ArrowLeft: "←", ArrowRight: "→", ArrowDown: "↓", ArrowUp: "↑",
  IntlBackslash: "<", IntlYen: "¥", IntlRo: "\\", NonConvert: "無変換", Convert: "変換",
  KanaMode: "かな", Lang1: "Lang1", Lang2: "Lang2", NumpadComma: ",",
};

function rowLegends(codes, legends) {
  return Object.fromEntries(codes.map((code, index) => [code, legends[index]]));
}

const azerty = {
  ...rowLegends(digits, '&é"\'(-è_çà'),
  Backquote: "²", Minus: ")", KeyQ: "A", KeyW: "Z", KeyA: "Q", KeyZ: "W", KeyM: ",",
  BracketLeft: "^", BracketRight: "$", Backslash: "*", Semicolon: "M", Quote: "Ù",
  Comma: ";", Period: ":", Slash: "!", AltRight: "AltGr",
};
const german = {
  Backquote: "^", Minus: "ß", Equal: "´", KeyY: "Z", KeyZ: "Y", BracketLeft: "Ü",
  BracketRight: "+", Backslash: "#", Semicolon: "Ö", Quote: "Ä", Slash: "-", AltRight: "AltGr",
};
const spanish = {
  Backquote: "º", Minus: "'", Equal: "¡", BracketLeft: "`", BracketRight: "+",
  Backslash: "Ç", Semicolon: "Ñ", Quote: "´", Slash: "-", AltRight: "AltGr",
};

const layouts = [
  ["us", "US QWERTY", "ansi"],
  ["uk", "UK QWERTY", "iso", { Backslash: "#", IntlBackslash: "\\", AltRight: "AltGr" }],
  ["dvorak", "Dvorak", "ansi", {
    ...rowLegends(upper, "',.PYFGCRL"), ...rowLegends(home, "AOEUIDHTN"),
    ...rowLegends(lower, ";QJKXBM"),
    Minus: "[", Equal: "]", BracketLeft: "/", BracketRight: "=", Semicolon: "S",
    Quote: "-", Comma: "W", Period: "V", Slash: "Z",
  }],
  ["colemak", "Colemak", "ansi", {
    ...rowLegends(upper, "QWFPGJLUY;"), ...rowLegends(home, "ARSTDHNEI"),
    KeyN: "K", Semicolon: "O",
  }],
  ["zh-cn", "Simplified Chinese (QWERTY)", "ansi"],
  ["ja-jis", "Japanese (JIS)", "jis", {
    Backquote: "半/全", Equal: "^", BracketLeft: "@", BracketRight: "[", Backslash: "]", Quote: ":",
  }],
  ["ko-kr", "Korean (2-set)", "ansi", {
    ...rowLegends(upper, upper.map((code, index) => code.at(-1) + " " + "ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ"[index])),
    ...rowLegends(home, home.map((code, index) => code.at(-1) + " " + "ㅁㄴㅇㄹㅎㅗㅓㅏㅣ"[index])),
    ...rowLegends(lower, lower.map((code, index) => code.at(-1) + " " + "ㅋㅌㅊㅍㅠㅜㅡ"[index])),
    Lang1: "한/영", Lang2: "한자",
  }, "language"],
  ["fr-fr", "French (France)", "iso", azerty],
  ["fr-be", "French (Belgium)", "iso", {
    ...azerty, Digit6: "§", Digit8: "!", Equal: "-", Backslash: "µ", Slash: "=",
  }],
  ["fr-ca", "French (Canada)", "iso", {
    Backquote: "#", BracketLeft: "^", BracketRight: "¸", Backslash: "<", Quote: "`",
    IntlBackslash: "«", Slash: "É", AltRight: "AltGr",
  }],
  ["de-de", "German (Germany)", "iso", german],
  ["de-ch", "German (Switzerland)", "iso", {
    ...german, Backquote: "§", Minus: "'", Equal: "^", BracketRight: "¨", Backslash: "$",
  }],
  ["es-es", "Spanish (Spain)", "iso", spanish],
  ["es-419", "Spanish (Latin America)", "iso", {
    ...spanish, Backquote: "|", Equal: "¿", BracketLeft: "´", Quote: "{", Backslash: "}",
  }],
  ["pt-br-abnt2", "Portuguese (Brazil ABNT2)", "abnt2", {
    Backquote: "'", BracketLeft: "´", BracketRight: "[", Backslash: "]", Semicolon: "Ç",
    Quote: "~", IntlBackslash: "\\", IntlRo: "/", Slash: ";", AltRight: "AltGr",
  }],
];

const variantChoices = new Map([
  ["us-intl", "US International"],
  ["fr-bepo", "French (Bépo)"],
  ["fr-ch", "French (Switzerland)"],
  ["fr-ca-multi", "Canadian Multilingual"],
  ["de-neo", "German (Neo)"],
  ["ja-kana", "Japanese (Kana)"],
  ["colemak-dh", "Colemak-DH"],
  ["fr-oss", "French (Alternative)"],
]);

export const keyboardLayoutChoices = Object.freeze([
  { value: "auto", label: "Automatic" },
  ...layouts.map(([value, label]) => ({ value, label })),
  ...Array.from(variantChoices, ([value, label]) => ({ value, label })),
].map(Object.freeze));

// The diagram follows the same five-row desk keyboard shown in the scene.
// Rectangles and outline vertices are normalized board coordinates, from the
// typist's side. Projecting onto the desk, including its rotation, is a consumer concern.
const rowPitch = 1 / 5;
const keyHeight = 10 / 60;
const keyGap = 2 / 264;
const forms = new Set(["ansi", "iso", "jis", "abnt2"]);
const sources = new Set(["browser", "windows", "macos", "xkb"]);
const physicalKeys = new Map();
const sourceEnvironments = { windows: "pc", macos: "apple", xkb: "pc" };
const pcModifierLabels = { MetaLeft: "Meta", MetaRight: "Meta", AltLeft: "Alt", AltRight: "Alt" };

function keyboardEnvironment(source, platform) {
  if (platform == null && Object.hasOwn(sourceEnvironments, source)) return sourceEnvironments[source];
  const name = platform ?? (globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || "");
  if (/^(apple|mac|ios|iphone|ipad)/i.test(name)) return "apple";
  if (/^(pc|win|linux|x11|xkb|chrome ?os|cros)/i.test(name)) return "pc";
  return "unknown";
}

function baseLabel(code, environment, form) {
  if (environment !== "apple") return pcModifierLabels[code] ?? defaultLabels[code];
  if (form === "jis") {
    if (code === "Lang1") return "かな";
    if (code === "Lang2") return "英数";
  }
  return defaultLabels[code];
}

function makePhysicalKeys(form, bottomStyle, environment) {
  const tallEnter = form !== "ansi";
  const hasIsoKey = form === "iso" || form === "abnt2";
  const hasRo = form === "jis" || form === "abnt2";
  const japanese = form === "jis";
  const languageKeys = bottomStyle === "language";
  const pc = environment === "pc";
  const leftModifiers = pc ? [["MetaLeft", 1.35], ["AltLeft", 1.2]] : [["AltLeft", 1.2], ["MetaLeft", 1.35]];
  const rightModifiers = pc ? [["AltRight", 1.2], ["MetaRight", 1.3]] : [["MetaRight", 1.3], ["AltRight", 1.2]];
  const rows = [
    ["Escape", "Backquote", ...digits, "Minus", "Equal", ...(japanese ? ["IntlYen", "Backspace"] : [["Backspace", 1.8]])],
    [["Tab", 1.5], ...upper, "BracketLeft", "BracketRight", [tallEnter ? "Enter" : "Backslash", 1.5]],
    [["CapsLock", 1.75], ...home, "Semicolon", "Quote", tallEnter ? "Backslash" : ["Enter", 2.25]],
    [
      ["ShiftLeft", hasIsoKey ? 1.25 : 2.25], ...(hasIsoKey ? ["IntlBackslash"] : []),
      ...lower, "Comma", "Period", "Slash", ...(hasRo ? ["IntlRo"] : []), ["ShiftRight", hasRo ? 1.75 : 2.75],
    ],
    [
      ["ControlLeft", 1.35], ...leftModifiers,
      ...(languageKeys ? [["Lang2", 1.2]] : japanese ? [["NonConvert", 1.2]] : []),
      ["Space", languageKeys ? 3.1 : japanese ? 2.3 : 5.5],
      ...(languageKeys ? [["Lang1", 1.2]] : japanese ? [["Convert", 1.2], "KanaMode"] : []),
      ...rightModifiers, "ControlRight", "ArrowLeft", "ArrowUp", "ArrowRight",
      ...(form === "abnt2" ? [[null, .35], "NumpadComma"] : []),
    ],
  ];

  return rows.flatMap((row, rowIndex) => {
    const widths = row.map((entry) => typeof entry === "string" ? 1 : entry[1]);
    // The tall Enter shares the right edge of the Q and A rows.
    const units = widths.reduce((total, width) => total + width, 0) + (tallEnter && rowIndex === 2 ? 1.25 : 0);
    let column = 0;
    return row.flatMap((entry, index) => {
      const code = typeof entry === "string" ? entry : entry[0];
      const x = column / units;
      column += widths[index];
      if (!code) return [];
      const y = rowIndex * rowPitch;
      const width = widths[index] / units - keyGap;
      const key = { code, x, y, width, height: keyHeight };
      if (code === "ArrowUp") {
        return [{ ...key, height: 4.5 / 60 }, { ...key, code: "ArrowDown", y: y + 5.5 / 60, height: 4.5 / 60 }];
      }
      if (code === "Enter" && tallEnter) {
        const right = x + width;
        const bottom = y + rowPitch + keyHeight;
        const stepX = x + .25 / units;
        const stepY = y + (rowPitch + keyHeight) / 2;
        // Absolute [x, y] pairs in the same coordinate system as the key's bounds.
        const outline = [[x, y], [right, y], [right, bottom], [stepX, bottom], [stepX, stepY], [x, stepY]];
        return [{ ...key, height: bottom - y, outline: Object.freeze(outline.map(Object.freeze)) }];
      }
      return [key];
    });
  });
}

function geometryFor(form, bottomStyle, environment) {
  const name = [form, bottomStyle, environment].join(":");
  if (!physicalKeys.has(name)) physicalKeys.set(name, makePhysicalKeys(form, bottomStyle, environment));
  return physicalKeys.get(name);
}

function makeModel(id, status, form, geometry, labelFor, { latinLabels, shiftLabels } = {}) {
  const eastAsianLegend = /[\u02c7\u02c9-\u02cb\u02d9\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/u;
  const keys = Object.freeze(geometry.map((key) => {
    const code = key.code;
    const entry = { ...key, label: labelFor(code) };
    if (latinLabels?.[code]) entry.latinLabel = latinLabels[code];
    if (shiftLabels?.[code]) entry.shiftLabel = shiftLabels[code];
    if (eastAsianLegend.test((entry.label ?? "") + (entry.shiftLabel ?? ""))) entry.usesEastAsianFont = true;
    return Object.freeze(entry);
  }));
  const byCode = new Map(keys.map((key) => [key.code, key]));
  return Object.freeze({ id, status, form, keys, byCode });
}

const fallback = { form: "ansi", labels: {}, models: new Map() };
const manualLayouts = new Map(layouts.map(([id, , form, labels = {}, bottomStyle]) => [
  id, { form, labels, bottomStyle, models: new Map() },
]));

function diagramBottom(form, environment, hasLanguageKey) {
  return hasLanguageKey || (form === "jis" && environment === "apple") ? "language" : "";
}

function presetModel(id, status, preset, environment) {
  const { form, labels, sparse, models } = preset;
  if (models.has(environment)) return models.get(environment);
  const bottomStyle = preset.bottomStyle ?? diagramBottom(form, environment, !!(labels.Lang1 || labels.Lang2));
  const labelFor = (code) => {
    let label = labels[code];
    if (environment === "apple" && code === "AltRight" && (label === "AltGr" || label === "Alt")) label = undefined;
    return sparse ? metadataLabel(code, label, environment, form) : label ?? baseLabel(code, environment, form);
  };
  const model = makeModel(id, status, form, geometryFor(form, bottomStyle, environment), labelFor, preset);
  models.set(environment, model);
  return model;
}

const spacingMarks = new Map([
  ["\u0300", "`"], ["\u0301", "´"], ["\u0302", "^"], ["\u0303", "~"], ["\u0304", "¯"],
  ["\u0306", "˘"], ["\u0307", "˙"], ["\u0308", "¨"], ["\u030A", "˚"], ["\u030B", "˝"],
  ["\u030C", "ˇ"], ["\u0327", "¸"], ["\u0328", "˛"],
]);
const forbiddenLabelCharacters = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
function validLabel(value) {
  return typeof value === "string" && value.length <= 24 && value.trim() && !forbiddenLabelCharacters.test(value);
}

function metadataLabel(code, label, environment, form) {
  if (label && /^\p{M}+$/u.test(label)) return spacingMarks.get(label) ?? ("◌" + label);
  return label ?? (printableCodes.has(code) ? "" : baseLabel(code, environment, form));
}

const noVariant = Promise.resolve(false);
const catalogById = new Map();
const loadedShards = new Map();
let shortcutLoad, catalogLoad, shardLoaders;

function knownLegends(labels) {
  return Object.fromEntries(Object.entries(labels ?? {}).filter(([code, label]) =>
    Object.hasOwn(defaultLabels, code) && validLabel(label)));
}

function cacheManualVariant(id, variant) {
  if (!forms.has(variant?.form) || !variant.labels || typeof variant.labels !== "object") return false;
  const labels = knownLegends(variant.labels);
  const latinLabels = knownLegends(variant.latinLabels), shiftLabels = knownLegends(variant.shiftLabels);
  const bottomStyle = diagramBottom(variant.form, "pc", !!(labels.Lang1 || labels.Lang2));
  const positions = geometryFor(variant.form, bottomStyle, "pc");
  if (!positions.some(({ code }) => labels[code] || latinLabels[code] || shiftLabels[code])) return false;
  manualLayouts.set(id, { form: variant.form, labels, latinLabels, shiftLabels, sparse: true, models: new Map() });
  return true;
}

export function loadKeyboardLayoutCatalog() {
  catalogLoad ??= import("./keyboard-layout-catalog.js").then((module) => {
    if (!Array.isArray(module.keyboardLayoutCatalog)) return [];
    shardLoaders = module.keyboardLayoutShards;
    for (const entry of module.keyboardLayoutCatalog) catalogById.set(entry.value, entry);
    return module.keyboardLayoutCatalog;
  }, () => []);
  return catalogLoad;
}

async function loadCatalogVariant(id) {
  await loadKeyboardLayoutCatalog();
  if (manualLayouts.has(id)) return true;
  const entry = catalogById.get(id);
  if (!entry || !Object.hasOwn(shardLoaders ?? {}, entry.shard)) return false;
  if (!loadedShards.has(entry.shard)) {
    loadedShards.set(entry.shard, shardLoaders[entry.shard]().then((module) => module.keyboardLayoutMaps, () => null));
  }
  const maps = await loadedShards.get(entry.shard);
  if (!maps || !Object.hasOwn(maps, entry.mapId)) return false;
  return manualLayouts.has(id) || cacheManualVariant(id, maps[entry.mapId]);
}

// The stage and Settings share each local import. Callers resolve again with
// their current preference after the selected data is available.
export function loadKeyboardLayoutVariant(id) {
  if (variantChoices.has(id)) {
    shortcutLoad ??= import("./keyboard-layout-variants.js").then(({ keyboardLayoutVariants }) => {
      for (const value of variantChoices.keys()) cacheManualVariant(value, keyboardLayoutVariants?.[value]);
      return true;
    }, () => false);
    return shortcutLoad;
  }
  if (typeof id === "string" && id.length <= 96 && /^(?:xkb:[\w-]+(?::[\w-]+)?|physical:[\w-]+)$/.test(id)) {
    return loadCatalogVariant(id);
  }
  return noVariant;
}

function compatibleForm(labels) {
  if (labels.has("IntlYen") || labels.has("Convert") || labels.has("NonConvert") || labels.has("KanaMode")) return "jis";
  if (labels.has("NumpadComma") || (labels.has("IntlRo") && labels.has("IntlBackslash"))) return "abnt2";
  if (labels.has("IntlRo")) return "jis";
  return labels.has("IntlBackslash") ? "iso" : "ansi";
}

let lastSystemSignature, lastSystemModel;

export function resolveKeyboardLayout(preference, snapshot, platform) {
  const environment = keyboardEnvironment(snapshot?.source, platform);
  const manual = manualLayouts.get(preference);
  if (manual) return presetModel(preference, "manual", manual, environment);
  if (!sources.has(snapshot?.source) || !snapshot.labels || typeof snapshot.labels !== "object") {
    return presetModel("us", "fallback", fallback, environment);
  }

  const labels = new Map(Object.entries(snapshot.labels).filter(([code, label]) => (
    Object.hasOwn(defaultLabels, code) && validLabel(label)
  )));
  const form = forms.has(snapshot.form) ? snapshot.form : null;
  const drawForm = form ?? compatibleForm(labels);
  const bottomStyle = diagramBottom(drawForm, environment, labels.has("Lang1") || labels.has("Lang2"));
  const geometry = geometryFor(drawForm, bottomStyle, environment);
  const visibleLabels = geometry.filter(({ code }) => labels.has(code));
  if (!visibleLabels.some(({ code }) => printableCodes.has(code))) {
    return presetModel("us", "fallback", fallback, environment);
  }
  const dead = new Set(Array.isArray(snapshot.deadKeys) ? snapshot.deadKeys : []);
  const signature = JSON.stringify([snapshot.source, form, drawForm, bottomStyle, environment,
    visibleLabels.map(({ code }) => [code, labels.get(code), dead.has(code)]),
  ]);
  if (signature === lastSystemSignature) return lastSystemModel;
  lastSystemSignature = signature;
  lastSystemModel = makeModel(snapshot.source, "system", form, geometry,
    (code) => metadataLabel(code, labels.get(code), environment, drawForm));
  return lastSystemModel;
}
