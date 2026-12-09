import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, ".tmp", "pages");
const renderer = path.join(output, "pet");
const workshop = path.join(output, "christmas");

await rm(output, { recursive: true, force: true });
await cp(path.join(root, "site"), output, { recursive: true });
await mkdir(renderer, { recursive: true });

for (const module of ["pet-stage.js", "pet-menu.js", "native-overlay.js", "cat-speech.js", "christmas-card.css", "christmas-card.js", "christmas-theme.js", "christmas-workshop-controls.js", "desk-devices.js", "face-markings.js", "back-markings.js", "settings-panel.js", "plugin-host.js", "i18n.js", "i18n-data.js", "updates.js"]) {
  await cp(path.join(root, "src", module), path.join(renderer, module));
}

const workshopAssets = {
  "pet-stage.js": ["meow-handover.wav"],
  "settings-panel.js": [
    "icon-master.png", "keyboard-mx-clear.wav", "keyboard-mx-blue.wav", "mouse-crisp.wav", "mouse-g502.wav",
  ],
};
await mkdir(path.join(workshop, "assets"));
await cp(path.join(root, "src", "styles.css"), path.join(workshop, "preview.css"));

// The two workshop entry modules share the other Pages renderer modules.
// Their image and audio URLs resolve relative to the workshop document.
for (const [module, assets] of Object.entries(workshopAssets)) {
  let source = await readFile(path.join(renderer, module), "utf8");
  if (module === "pet-stage.js") {
    source = source.replace('"./settings-panel.js"', '"./workshop-settings-panel.js"');
  }
  if (module === "settings-panel.js") {
    source = source.replaceAll('"catz.preview.', '"catz.christmas.');
  }
  for (const asset of assets) {
    await cp(path.join(root, "assets", asset), path.join(workshop, "assets", asset));
    source = source.replaceAll(`"/assets/${asset}"`, `"./assets/${asset}"`);
  }
  await writeFile(path.join(renderer, `workshop-${module}`), source);
}

console.log(`Catz Pages built → ${path.relative(root, output)}`);
