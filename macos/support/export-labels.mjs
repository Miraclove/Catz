import { readFile, writeFile } from "node:fs/promises";
import { LANGUAGES, setLanguage, t } from "../../src/i18n.js";

// The native app reads this catalog from its bundle. The same translations
// drive the existing Web and Windows interfaces.
globalThis.document = { documentElement: {}, querySelector: () => null, body: null };

const keys = [
  "Add Your Cat", "Add cat", "Always on top", "Appearance & motion", "Back", "Black Cat", "Blaze", "Cat breed",
  "Cat name", "Cat position", "Cat preview", "Catz settings", "Close settings", "Coat", "Desktop pet size",
  "Desktop window", "Enable Input Monitoring", "Eyes", "Find my cat", "Front", "General", "Global keyboard & mouse",
  "Handover animation", "Hide cat", "Input Monitoring", "Input Sync", "Key bubbles", "Keyboard clicks", "Keycap labels",
  "Keyboard feedback", "Language", "Left click", "Middle click", "Mouse clicks", "Mouse passthrough", "New cat",
  "Open Privacy & Security → Input Monitoring, enable Catz, then reopen as prompted.", "Orange Tabby",
  "Pause input sync", "Preview angle", "Privacy", "Privacy & Permissions", "Privacy mode", "Quit Catz", "Ragdoll",
  "Reduce motion", "Restore", "Resume input sync", "Right click", "Save changes", "Saved cats", "Settings",
  "Show cat", "Siamese", "Side", "Space",
  "Sync is paused. The cat will not react to input.", "System permissions", "Test notification",
  "The cat is following your keyboard and mouse.", "↑ Scroll", "↓ Scroll", "{cat} sits by the keyboard and mouse",
  "Keyboard and mouse state is processed in memory only. When secure input is active, the cat pauses keyboard feedback.",
  "Lets the mouse reach windows behind the cat. Click the leaf to restore interaction.",
  "Privacy mode is on. Typing shows only anonymous paw taps.",
].sort();

const strings = {};
for (const { id } of LANGUAGES) {
  setLanguage(id);
  strings[id] = Object.fromEntries(keys.map((key) => [key, t(key)]));
  if (id !== "en") {
    const required = ["Settings", "Cat breed", "Language", "Hide cat", "Test notification"];
    const missing = required.filter((key) => strings[id][key] === key);
    if (missing.length) throw new Error(`${id} is missing ${missing.join(", ")}`);
  }
}

const target = new URL("Labels.json", import.meta.url);
const output = JSON.stringify({ languages: LANGUAGES, strings }, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (await readFile(target, "utf8") !== output) throw new Error("Regenerate with node macos/support/export-labels.mjs");
} else {
  await writeFile(target, output);
}
