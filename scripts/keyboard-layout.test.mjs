import assert from "node:assert/strict";
import test from "node:test";

const keyboard = await import("../src/keyboard-layout.js").catch((error) => {
  if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
  return {};
});
const { keyboardLayoutChoices, resolveKeyboardLayout } = keyboard;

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
  assert.deepEqual(keyboardLayoutChoices?.map(({ value }) => value), ["auto", ...layouts.map(([id]) => id)]);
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
  const ansi = resolveKeyboardLayout?.("us")?.byCode;
  assert.ok(ansi, "ANSI geometry exists");
  const iso = resolveKeyboardLayout("uk").byCode;
  const jis = resolveKeyboardLayout("ja-jis").byCode;
  const abnt = resolveKeyboardLayout("pt-br-abnt2").byCode;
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
  const korean = resolveKeyboardLayout("ko-kr").byCode;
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
    const model = resolveKeyboardLayout?.("auto", { source, form, labels: { [code]: label } });
    assert.equal(model?.status, "system", source);
    assert.equal(model.form, form, source);
    assert.equal(model.byCode.get(code).label, label, source);
  }
});

test("unknown forms use compatible positions disclosed by their metadata", () => {
  const model = resolveKeyboardLayout?.("auto", {
    source: "browser", form: null, labels: { IntlBackslash: "\\", IntlRo: "/" },
  });
  assert.equal(model?.form, null);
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

test("the automatic model falls back when no usable metadata is available", () => {
  for (const snapshot of [
    null, { source: "browser", labels: {} }, { source: "browser", labels: { KeyQ: "\n" } },
    { source: "unrecognized", form: "iso", labels: { KeyQ: "x" } },
    { source: "xkb", form: "ansi", labels: { UnknownCode: "x" } },
  ]) {
    const model = resolveKeyboardLayout?.("unknown-preference", snapshot);
    assert.equal(model?.status, "fallback");
    assert.equal(model.id, "us");
    assert.equal(model.byCode.get("KeyQ").label, "Q");
  }
});

test("dead-key legends are spacing glyphs without composing text", () => {
  const model = resolveKeyboardLayout?.("auto", {
    source: "xkb", form: "iso", labels: { Quote: "\u0301", BracketLeft: "^", Equal: "\u0335", AltRight: "AltGr" },
    deadKeys: ["Quote", "BracketLeft", "Equal"],
  });
  assert.equal(model?.byCode.get("Quote").label, "´");
  assert.equal(model.byCode.get("BracketLeft").label, "^");
  assert.equal(model.byCode.get("Equal").label, "◌\u0335");
  assert.equal(model.byCode.get("AltRight").label, "AltGr");
});

test("unchanged snapshots preserve model identity through settings updates", () => {
  const before = { source: "xkb", form: "iso", labels: { KeyQ: "a", Quote: "^" }, deadKeys: ["Quote"] };
  const after = { source: "xkb", form: "iso", labels: { Quote: "^", KeyQ: "a" }, deadKeys: ["Quote"] };
  const first = resolveKeyboardLayout?.("auto", before);
  assert.ok(first, "system model exists");
  assert.equal(resolveKeyboardLayout("auto", after), first);
  const manual = resolveKeyboardLayout("dvorak", before);
  assert.equal(resolveKeyboardLayout("dvorak", null), manual);
  assert.notEqual(resolveKeyboardLayout("auto", { ...after, deadKeys: [] }), first);
});
