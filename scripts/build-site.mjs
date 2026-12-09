import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, ".tmp", "pages");
const renderer = path.join(output, "pet");

await rm(output, { recursive: true, force: true });
await cp(path.join(root, "site"), output, { recursive: true });
await mkdir(renderer, { recursive: true });

for (const module of ["pet-stage.js", "pet-menu.js", "native-overlay.js", "cat-speech.js", "christmas-theme.js", "christmas-workshop-controls.js", "desk-devices.js", "face-markings.js", "back-markings.js", "settings-panel.js", "plugin-host.js", "i18n.js", "i18n-data.js", "updates.js"]) {
  await cp(path.join(root, "src", module), path.join(renderer, module));
}

console.log(`Catz Pages built → ${path.relative(root, output)}`);
