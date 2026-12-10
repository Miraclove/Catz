import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { keyboardLayoutChoices, loadKeyboardLayoutVariant, resolveKeyboardLayout } from "../src/keyboard-layout.js";

test("manual layouts cover the contracted physical arrangements", () => {
  const layouts = [
    ["us", "ansi", "KeyA", "A"], ["uk", "iso", "Backslash", "#"],
    ["dvorak", "ansi", "KeyQ", "'"], ["colemak", "ansi", "KeyE", "F"],
    ["zh-cn", "ansi", "KeyQ", "Q"], ["ja-jis", "jis", "IntlYen", "¥"],
    ["ko-kr", "ansi", "KeyQ", "Q ㅂ"], ["fr-fr", "iso", "KeyQ", "A"],
    ["fr-be", "iso", "Digit6", "§"], ["fr-ca", "iso", "Slash", "É"],
    ["de-de", "iso", "Semicolon", "Ö"], ["de-ch", "iso", "Backquote", "§"],
    ["es-es", "iso", "Semicolon", "Ñ"], ["es-419", "iso", "Backquote", "|"],
    ["pt-br-abnt2", "abnt2", "Semicolon", "Ç"],
  ];
  assert.deepEqual(keyboardLayoutChoices.slice(0, 16).map(({ value }) => value), ["auto", ...layouts.map(([id]) => id)]);
  for (const [id, form, code, label] of layouts) {
    const model = resolveKeyboardLayout(id, { source: "xkb", form: "ansi", labels: { KeyA: "b" } });
    assert.equal(model.status, "manual", id);
    assert.equal(model.id, id);
    assert.equal(model.form, form, id);
    assert.equal(model.byCode.get(code).label, label, id);
    assert.equal(model.byCode.size, model.keys.length, id);
    for (const key of model.keys) {
      assert.equal(model.byCode.get(key.code), key);
      assert.ok(key.x >= 0 && key.y >= 0 && key.width > 0 && key.height > 0, key.code);
      assert.ok(key.x + key.width <= 1 && key.y + key.height <= 1, key.code);
    }
  }
});

test("international keys occupy the physical gaps in their respective forms", () => {
  const ansi = resolveKeyboardLayout("us", null, "Linux").byCode;
  const iso = resolveKeyboardLayout("uk", null, "Linux").byCode;
  const jis = resolveKeyboardLayout("ja-jis", null, "Linux").byCode;
  const abnt = resolveKeyboardLayout("pt-br-abnt2", null, "Linux").byCode;
  assert.ok(ansi.get("Escape").x < ansi.get("Backquote").x);
  assert.ok(ansi.get("ArrowUp").y < ansi.get("ArrowDown").y);
  assert.ok(!ansi.has("IntlBackslash") && !ansi.get("Enter").outline);
  assert.ok(iso.get("ShiftLeft").width < ansi.get("ShiftLeft").width);
  assert.ok(iso.get("IntlBackslash").x < iso.get("KeyZ").x);
  assert.ok(iso.get("Backslash").y > ansi.get("Backslash").y);
  for (const keys of [iso, jis, abnt]) {
    const enter = keys.get("Enter");
    assert.equal(enter.outline.length, 6);
    assert.ok(enter.y < keys.get("Backslash").y);
    assert.ok(enter.outline[4][0] > enter.x, "the lower part of Enter has an inset");
  }
  assert.ok(jis.get("IntlYen").x < jis.get("Backspace").x);
  assert.ok(jis.get("IntlRo").x < jis.get("ShiftRight").x);
  assert.ok(jis.get("NonConvert").x < jis.get("Space").x);
  assert.ok(jis.get("Space").x < jis.get("Convert").x);
  assert.ok(jis.get("Convert").x < jis.get("KanaMode").x);
  assert.ok(abnt.has("IntlBackslash") && abnt.has("IntlRo"));
  assert.ok(abnt.get("ShiftRight").width < iso.get("ShiftRight").width);
  assert.equal(abnt.get("NumpadComma")?.label, ",");
  assert.ok(abnt.get("NumpadComma").x > abnt.get("ArrowRight").x);
  assert.notEqual(abnt.get("NumpadComma"), abnt.get("Comma"));
  const korean = resolveKeyboardLayout("ko-kr", null, "Linux").byCode;
  assert.ok(korean.get("Lang2").x < korean.get("Space").x);
  assert.ok(korean.get("Lang1").x > korean.get("Space").x);
});

test("public operating-system legends are rendered at the reported physical codes", () => {
  const fixtures = [
    ["xkb", "iso", "KeyQ", "a"],
    ["windows", "iso", "Semicolon", "ö"],
    ["browser", null, "Semicolon", "ñ"],
    ["xkb", "abnt2", "Semicolon", "ç"],
    ["macos", "jis", "IntlRo", "ロ"],
  ];
  for (const [source, form, code, label] of fixtures) {
    const model = resolveKeyboardLayout("auto", { source, form, labels: { [code]: label } });
    assert.equal(model.status, "system", source);
    assert.equal(model.form, form, source);
    assert.equal(model.byCode.get(code).label, label, source);
  }
});

test("unknown forms use compatible positions disclosed by their metadata", () => {
  const model = resolveKeyboardLayout("auto", {
    source: "browser", form: null, labels: { IntlBackslash: "\\", IntlRo: "/" },
  });
  assert.equal(model.form, null);
  assert.equal(model.byCode.get("IntlBackslash").label, "\\");
  assert.equal(model.byCode.get("IntlRo").label, "/");
  assert.ok(model.byCode.get("Enter").outline);

  const mac = resolveKeyboardLayout("auto", {
    source: "macos", form: "jis", labels: { IntlYen: "¥", Lang1: "かな", Lang2: "英数" },
  });
  assert.equal(mac.byCode.get("Lang1").label, "かな");
  assert.equal(mac.byCode.get("Lang2").label, "英数");
  assert.ok(mac.byCode.get("Lang2").x < mac.byCode.get("Space").x);
  assert.ok(mac.byCode.get("Lang1").x > mac.byCode.get("Space").x);
});

test("PC and Apple modifier rows reflect the environment independently of form", () => {
  const pc = resolveKeyboardLayout("auto", {
    source: "xkb", form: "iso", labels: { KeyQ: "q", AltRight: "AltGr" },
  }).byCode;
  const apple = resolveKeyboardLayout("auto", {
    source: "macos", form: "iso", labels: { KeyQ: "q" },
  }).byCode;
  for (const [keys, order] of [
    [pc, ["ControlLeft", "MetaLeft", "AltLeft", "Space", "AltRight", "MetaRight", "ControlRight"]],
    [apple, ["ControlLeft", "AltLeft", "MetaLeft", "Space", "MetaRight", "AltRight", "ControlRight"]],
  ]) {
    assert.deepEqual(order.map((code) => keys.get(code)).sort((a, b) => a.x - b.x).map(({ code }) => code), order);
    assert.ok(keys.get("Enter").outline, "the two platforms still use the same ISO shape");
  }
  assert.equal(pc.get("MetaLeft").label, "Meta");
  assert.equal(pc.get("AltLeft").label, "Alt");
  assert.equal(pc.get("AltRight").label, "AltGr");
  assert.equal(apple.get("MetaLeft").label, "⌘");
  assert.equal(apple.get("AltRight").label, "⌥");
});

test("fallback and manual modifier legends use a known platform without a system map", () => {
  assert.equal(resolveKeyboardLayout("auto", null, "Windows").byCode.get("AltRight").label, "Alt");
  assert.equal(resolveKeyboardLayout("uk", null, "Windows").byCode.get("AltRight").label, "AltGr");
  assert.equal(resolveKeyboardLayout("uk", null, "MacIntel").byCode.get("AltRight").label, "⌥");
  const jis = resolveKeyboardLayout("ja-jis", null, "MacIntel").byCode;
  assert.equal(jis.get("Lang1")?.label, "かな");
  assert.equal(jis.get("Lang2")?.label, "英数");
});

test("the automatic model falls back when no usable metadata is available", () => {
  for (const snapshot of [
    null, { source: "browser", labels: {} }, { source: "browser", labels: { KeyQ: "\n" } },
    { source: "unrecognized", form: "iso", labels: { KeyQ: "x" } },
    { source: "xkb", form: "ansi", labels: { UnknownCode: "x" } },
    { source: "xkb", form: "iso", labels: { AltRight: "AltGr" } },
    { source: "windows", form: "iso", labels: { ArrowDown: "↓", ControlLeft: "Ctrl" } },
  ]) {
    const model = resolveKeyboardLayout("unknown-preference", snapshot);
    assert.equal(model.status, "fallback");
    assert.equal(model.id, "us");
    assert.equal(model.byCode.get("KeyQ").label, "Q");
  }
});

test("dead-key legends are spacing glyphs without composing text", () => {
  const model = resolveKeyboardLayout("auto", {
    source: "xkb", form: "iso", labels: { Quote: "\u0301", BracketLeft: "^", Equal: "\u0335", AltRight: "AltGr" },
    deadKeys: ["Quote", "BracketLeft", "Equal"],
  });
  assert.equal(model.byCode.get("Quote").label, "´");
  assert.equal(model.byCode.get("BracketLeft").label, "^");
  assert.equal(model.byCode.get("Equal").label, "◌\u0335");
  assert.equal(model.byCode.get("AltRight").label, "AltGr");
});

test("a sparse Canadian multilingual base layer leaves missing printable legends blank", () => {
  // ca(multi-2gr), XKB group 0, level 0. These empty positions have no base symbol.
  const model = resolveKeyboardLayout("auto", {
    source: "xkb", form: "iso", labels: { KeyA: "æ", KeyW: "ł", KeyE: "œ", Semicolon: "´", IntlBackslash: "<" },
    deadKeys: ["Semicolon"],
  });
  assert.equal(model.status, "system");
  for (const code of ["KeyQ", "KeyF", "KeyZ", "KeyX", "Slash"]) assert.equal(model.byCode.get(code).label, "", code);
  assert.equal(model.byCode.get("KeyA").label, "æ");
  assert.equal(model.byCode.get("Semicolon").label, "´");
  assert.equal(model.byCode.get("Backspace").label, "⌫");
});

test("unchanged snapshots preserve model identity through settings updates", () => {
  const before = { source: "xkb", form: "iso", labels: { KeyQ: "a", Quote: "^" }, deadKeys: ["Quote"] };
  const after = { source: "xkb", form: "iso", labels: { Quote: "^", KeyQ: "a" }, deadKeys: ["Quote"] };
  const first = resolveKeyboardLayout("auto", before);
  assert.equal(resolveKeyboardLayout("auto", after), first);
  const manual = resolveKeyboardLayout("dvorak", before);
  assert.equal(resolveKeyboardLayout("dvorak", null, "Linux"), manual);
  assert.notEqual(resolveKeyboardLayout("auto", { ...after, deadKeys: [] }), first);
});

test("optional layouts can be selected before loading the local variant module", () => {
  assert.deepEqual(keyboardLayoutChoices.slice(16).map(({ value }) => value), [
    "us-intl", "fr-bepo", "fr-ch", "fr-ca-multi", "de-neo", "ja-kana", "colemak-dh", "fr-oss",
  ]);
  const snapshot = { source: "xkb", form: "iso", labels: { KeyQ: "a" } };
  assert.equal(resolveKeyboardLayout("fr-bepo", snapshot), resolveKeyboardLayout("auto", snapshot));
});

test("core selections and unknown IDs do not need the optional module", async () => {
  assert.equal(await loadKeyboardLayoutVariant("us"), false);
  assert.equal(await loadKeyboardLayoutVariant("unrecognized"), false);
});

test("registered XKB variants load one shared local shard on demand", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "catz-layout-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const fixture = (file) => join(directory, file);
  await copyFile(new URL("../src/keyboard-layout.js", import.meta.url), fixture("model.mjs"));
  await writeFile(fixture("package.json"), '{"type":"module"}');
  await writeFile(fixture("keyboard-layout-catalog.js"), `
    import { appendFileSync } from "node:fs";
    const trace = (entry) => appendFileSync(new URL("trace", import.meta.url), entry + "\\n");
    trace("catalog");
    export const keyboardLayoutCatalog = [
      { value: "xkb:pt", label: "Portuguese", form: "iso", shard: "a", mapId: "map-a" },
      { value: "xkb:fr:afnor", label: "French (AFNOR)", form: "iso", shard: "a", mapId: "map-b" },
      { value: "physical:ko-390", label: "Korean 390", form: "ansi", shard: "physical", mapId: "ko-390" },
    ];
    export const keyboardLayoutShards = {
      a: () => { trace("a"); return import("./a.js"); },
      b: () => { trace("b"); throw new Error("unexpected shard"); },
      physical: () => { trace("physical"); return import("./physical.js"); },
    };
  `);
  await writeFile(fixture("physical.js"), `
    export const keyboardLayoutMaps = {
      "ko-390": { form: "ansi", labels: { KeyQ: "ㅅ" }, latinLabels: { KeyQ: "Q" }, shiftLabels: { KeyQ: "ㅍ" }, deadKeys: [] },
    };
  `);
  await writeFile(fixture("a.js"), `
    export const keyboardLayoutMaps = {
      "map-a": { form: "iso", labels: { KeyQ: "q", Semicolon: "ç" }, deadKeys: [] },
      "map-b": { form: "iso", labels: { KeyQ: "a" }, deadKeys: [] },
    };
  `);
  const model = await import(pathToFileURL(fixture("model.mjs")));
  assert.equal(model.resolveKeyboardLayout("us").status, "manual");
  assert.equal(model.resolveKeyboardLayout("xkb:pt").status, "fallback");
  await assert.rejects(readFile(fixture("trace")), { code: "ENOENT" });

  const catalogLoad = model.loadKeyboardLayoutCatalog();
  assert.equal(model.loadKeyboardLayoutCatalog(), catalogLoad);
  const catalog = await catalogLoad;
  assert.equal(catalog.length, 3);
  assert.equal(await model.loadKeyboardLayoutVariant("xkb:unknown"), false);
  assert.equal(await readFile(fixture("trace"), "utf8"), "catalog\n");

  assert.deepEqual(await Promise.all([
    model.loadKeyboardLayoutVariant("xkb:pt"),
    model.loadKeyboardLayoutVariant("xkb:fr:afnor"),
    model.loadKeyboardLayoutVariant("xkb:pt"),
  ]), [true, true, true]);
  assert.equal(await readFile(fixture("trace"), "utf8"), "catalog\na\n");
  assert.equal(model.resolveKeyboardLayout("xkb:pt").byCode.get("Semicolon").label, "ç");
  const afnor = model.resolveKeyboardLayout("xkb:fr:afnor");
  assert.equal(afnor.status, "manual");
  assert.equal(afnor.byCode.get("KeyQ").label, "a");
  assert.equal(afnor.byCode.get("Semicolon").label, "");

  assert.equal(await model.loadKeyboardLayoutVariant("physical:ko-390"), true);
  const korean = model.resolveKeyboardLayout("physical:ko-390");
  const keyQ = korean.byCode.get("KeyQ");
  assert.equal(keyQ.label, "ㅅ");
  assert.equal(keyQ.latinLabel, "Q");
  assert.equal(keyQ.shiftLabel, "ㅍ");
  assert.equal(keyQ.x, model.resolveKeyboardLayout("us").byCode.get("KeyQ").x);
  assert.equal(await readFile(fixture("trace"), "utf8"), "catalog\na\nphysical\n");
});
