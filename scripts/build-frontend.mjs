import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const entry of ["index.html", "settings.html", "src", "assets"]) {
  await cp(path.join(root, entry), path.join(dist, entry), { recursive: true });
}

console.log(`frontend built → ${path.relative(root, dist)}`);
