import { copyFile, mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const layoutData = "src/keyboard-layout-data";
const licenseDirectory = "assets/licenses";
const layoutNotices = ["xkeyboard-config-notice.txt", "keyboard-layout-lgpl-2.1.txt", "keyboard-east-asian-license.txt"];

const runtime = [
  "index.html", "settings.html", "tray-menu.html",
  "src/ai-studio.js", "src/autostart.js", "src/back-markings.js",
  "src/cat-preview-editor.js", "src/cat-speech.js", "src/christmas-card.css",
  "src/christmas-card.js", "src/christmas-theme.js",
  "src/christmas-workshop-controls.js", "src/connect.js",
  "src/desk-devices.js", "src/face-markings.js", "src/i18n-data.js", "src/i18n.js",
  "src/keyboard-layout.js", "src/keyboard-layout-system.js",
  "src/keyboard-layout-catalog.js", "src/keyboard-layout-variants.js",
  ...(await readdir(path.join(root, layoutData)))
    .filter((file) => file.endsWith(".js"))
    .map((file) => path.join(layoutData, file)),
  "src/language-picker.js",
  "src/native-overlay.js", "src/pet-menu.js", "src/pet-stage.js", "src/plugin-host.js",
  "src/settings-main.js", "src/settings-panel.js", "src/studio.js", "src/styles.css",
  "src/tray-menu.js", "src/updates.js", "src/vision-provider.js",
  "assets/icon-master.png", "assets/keyboard-mx-blue.wav", "assets/keyboard-mx-clear.wav", "assets/meow-handover.wav",
  "assets/mouse-crisp.wav", "assets/mouse-g502.wav", "assets/keyboard-east-asian.woff2",
];
const debugEntrypoints = /__mosslingDebug|__catzPluginHost|qa_tray_rendered|Catz Upgrade Fixture/;
for (const entry of runtime.filter((file) => !file.startsWith("assets/"))) {
  if (debugEntrypoints.test(await readFile(path.join(root, entry), "utf8"))) {
    throw new Error(`Development-only entry point in ${entry}`);
  }
}

await rm(dist, { recursive: true, force: true });
await Promise.all([layoutData, licenseDirectory].map((dir) => mkdir(path.join(dist, dir), { recursive: true })));

await Promise.all(runtime.map((entry) => copyFile(path.join(root, entry), path.join(dist, entry))));
for (const notice of layoutNotices) {
  await copyFile(path.join(root, "docs/third-party", notice), path.join(dist, licenseDirectory, notice));
}

console.log(`frontend built → ${path.relative(root, dist)}`);
