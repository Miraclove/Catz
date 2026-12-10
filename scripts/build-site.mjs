import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, ".tmp", "pages");
const renderer = path.join(output, "pet");

await rm(output, { recursive: true, force: true });
await cp(path.join(root, "site"), output, { recursive: true });
await mkdir(renderer, { recursive: true });

const modules = [
  "pet-stage.js", "pet-menu.js", "native-overlay.js", "cat-speech.js", "desk-devices.js", "face-markings.js",
  "back-markings.js", "settings-panel.js", "plugin-host.js", "i18n.js", "i18n-data.js", "updates.js",
  "keyboard-layout.js", "keyboard-layout-system.js", "keyboard-layout-catalog.js",
  "keyboard-layout-variants.js", "language-picker.js",
];
for (const module of modules) {
  await cp(path.join(root, "src", module), path.join(renderer, module));
}
await cp(path.join(root, "src/keyboard-layout-data"), path.join(renderer, "keyboard-layout-data"), { recursive: true });
await cp(path.join(root, "assets/keyboard-east-asian.woff2"), path.join(output, "assets/keyboard-east-asian.woff2"));
for (const notice of ["xkeyboard-config-notice.txt", "keyboard-layout-lgpl-2.1.txt", "keyboard-east-asian-license.txt"]) {
  await cp(path.join(root, "docs/third-party", notice), path.join(output, "assets/licenses", notice));
}

console.log(`Catz Pages built → ${path.relative(root, output)}`);
