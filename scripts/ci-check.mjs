import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set(["node_modules", "target", ".git", "dist", ".toolchain", "artifacts", ".tmp"]);
const TEXT_EXTENSIONS = new Set([".js", ".json", ".html", ".css", ".md", ".toml", ".yml", ".yaml", ".rs", ".ps1", ".mjs"]);
const errors = [];
const checked = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(full);
    } else if (TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      checked.push(full);
    }
  }
}

await walk(root);

const forbidden = [new RegExp(Buffer.from("Y2xhY2s=", "base64").toString("utf8"), "i")];
for (const file of checked) {
  if (file === path.join(root, "scripts", "ci-check.mjs")) continue;
  const text = await readFile(file, "utf8");
  for (const pattern of forbidden) {
    if (pattern.test(text)) {
      errors.push(`${path.relative(root, file)} contains forbidden legacy text ${pattern}`);
    }
  }
}

const { SOURCE, TRANSLATIONS } = await import("../src/i18n-data.js");
if (!Array.isArray(SOURCE) || SOURCE.length < 100) {
  errors.push(`i18n source list is too short (${SOURCE?.length ?? 0})`);
}
for (const [locale, values] of Object.entries(TRANSLATIONS)) {
  if (!Array.isArray(values) || values.length !== SOURCE.length) {
    errors.push(`i18n ${locale} has ${values?.length ?? 0} values, expected ${SOURCE.length}`);
    continue;
  }
  values.forEach((value, index) => {
    if (typeof value !== "string" || !value.trim()) {
      errors.push(`i18n ${locale} entry ${index} is empty`);
    }
  });
}

for (const file of ["package.json", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml"]) {
  const text = await readFile(path.join(root, file), "utf8");
  if (!/0\.3\.0/.test(text)) errors.push(`${file} is not at version 0.3.0`);
}
const license = await readFile(path.join(root, "LICENSE"), "utf8");
if (!license.startsWith("MIT License")) errors.push("LICENSE is not MIT");

for (const file of ["site/index.html", "site/styles.css", "site/script.js", ".github/workflows/pages.yml"]) {
  try {
    await readFile(path.join(root, file));
  } catch {
    errors.push(`missing ${file}`);
  }
}

if (errors.length) {
  console.error("Catz CI checks failed:");
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log(`Catz CI checks passed (${checked.length} text files, ${SOURCE.length} translated strings, ${Object.keys(TRANSLATIONS).length} locales).`);
