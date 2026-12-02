import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releaseVersion = JSON.parse(await readFile(path.join(root, "package.json"), "utf8")).version;
const SKIP = new Set(["node_modules", "target", ".git", "dist", ".toolchain", "artifacts", ".tmp", ".build", ".swiftpm"]);
const TEXT_EXTENSIONS = new Set([".js", ".json", ".html", ".css", ".md", ".toml", ".yml", ".yaml", ".rs", ".ps1", ".mjs", ".swift", ".sh", ".plist", ".entitlements"]);
const SIGNING_EXTENSIONS = new Set([
  ".p8", ".p12", ".pfx", ".cer", ".certsigningrequest", ".mobileprovision", ".provisionprofile",
]);
const PRIVATE_KEY_HEADER = "-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY( BLOCK)?-----";
const privateKeyHeader = new RegExp(PRIVATE_KEY_HEADER);
const errors = [];
const checked = [];
const signingFiles = new Set();
const gitOptions = { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };

function checkTrackedSigningFiles() {
  let gitRoot;
  try {
    gitRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], gitOptions).trim();
  } catch (error) {
    // A source archive can still run the filesystem checks below.
    if (process.env.GITHUB_ACTIONS === "true") throw error;
    return;
  }
  if (path.relative(gitRoot, root) !== "") return;

  const tracked = execFileSync("git", ["ls-files", "--cached", "-z"], gitOptions).split("\0");
  for (const file of tracked) {
    if (SIGNING_EXTENSIONS.has(path.extname(file).toLowerCase())) signingFiles.add(file);
  }

  try {
    const matches = execFileSync("git", [
      "grep", "--cached", "--full-name", "--no-color", "-I", "-l", "-z", "-E", "--", PRIVATE_KEY_HEADER,
    ], gitOptions);
    for (const file of matches.split("\0")) {
      if (file) signingFiles.add(file);
    }
  } catch (error) {
    if (error.status !== 1) throw error;
  }
}

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(full);
    } else {
      const extension = path.extname(entry.name).toLowerCase();
      if (SIGNING_EXTENSIONS.has(extension)) signingFiles.add(path.relative(root, full));
      if (TEXT_EXTENSIONS.has(extension)) checked.push(full);
    }
  }
}

checkTrackedSigningFiles();
await walk(root);

const forbidden = [new RegExp(Buffer.from("Y2xhY2s=", "base64").toString("utf8"), "i")];
for (const file of checked) {
  if (file === path.join(root, "scripts", "ci-check.mjs")) continue;
  const text = await readFile(file, "utf8");
  if (privateKeyHeader.test(text)) signingFiles.add(path.relative(root, file));
  for (const pattern of forbidden) {
    if (pattern.test(text)) {
      errors.push(`${path.relative(root, file)} contains forbidden legacy text ${pattern}`);
    }
  }
}
for (const file of signingFiles) {
  errors.push(`Keep signing files and private keys outside the repository: ${JSON.stringify(file)}`);
}

const { SOURCE, TRANSLATIONS } = await import("../src/i18n-data.js");
const { LANGUAGES } = await import("../src/i18n.js");
const translatedLanguages = LANGUAGES.filter(({ id }) => id !== "en").map(({ id }) => id).sort();
if (Object.keys(TRANSLATIONS).sort().join(",") !== translatedLanguages.join(",")) {
  errors.push("Translation tables do not match the language picker");
}
if (!Array.isArray(SOURCE) || SOURCE.length < 100) {
  errors.push(`i18n source list is too short (${SOURCE?.length ?? 0})`);
}
const placeholders = (message) => [...message.matchAll(/\{\w+\}/g)].map(([token]) => token).sort().join(",");
if (new Set(SOURCE).size !== SOURCE.length) errors.push("i18n source list has duplicate entries");
for (const [locale, values] of Object.entries(TRANSLATIONS)) {
  if (!Array.isArray(values) || values.length !== SOURCE.length) {
    errors.push(`i18n ${locale} has ${values?.length ?? 0} values, expected ${SOURCE.length}`);
    continue;
  }
  values.forEach((value, index) => {
    if (typeof value !== "string" || !value.trim()) {
      errors.push(`i18n ${locale} entry ${index} is empty`);
    } else if (placeholders(value) !== placeholders(SOURCE[index])) {
      errors.push(`i18n ${locale} entry ${index} has mismatched placeholders`);
    }
  });
}

const read = (file) => readFile(path.join(root, file), "utf8");
const lockfile = JSON.parse(await read("package-lock.json"));
const versions = {
  "package-lock.json": lockfile.version,
  "package-lock.json root": lockfile.packages[""].version,
  "tauri.conf.json": JSON.parse(await read("src-tauri/tauri.conf.json")).version,
  "Cargo.toml": (await read("src-tauri/Cargo.toml")).match(/^version = "([^"]+)"/m)?.[1],
  "Cargo.lock": (await read("src-tauri/Cargo.lock")).match(/\[\[package\]\]\r?\nname = "catz"\r?\nversion = "([^"]+)"/)?.[1],
  "browser settings": (await read("src/settings-panel.js")).match(/\bJ="([^"]+)", U="catz\.preview\.breed"/)?.[1],
};
for (const [file, version] of Object.entries(versions)) {
  if (version !== releaseVersion) errors.push(`${file} is not at version ${releaseVersion}`);
}
for (const tag of ["v0.3.0", `v${releaseVersion}`]) {
  const notes = await read(`docs/releases/${tag}.md`);
  const headings = new Set([...notes.matchAll(/^## (.+)$/gm)].map((match) => match[1].trim()));
  for (const title of ["Highlights", "Added", "Changed", "Fixed", "Downloads", "Upgrade notes", "Verification", "License"]) {
    if (!headings.has(title)) errors.push(`Release notes for ${tag} are missing ${title}`);
  }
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
