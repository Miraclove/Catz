import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const [, , output, source = path.resolve(here, "../../src")] = process.argv;
if (!output) throw new Error("Pass the output path for the desktop renderer bundle.");

await build({
  stdin: {
    contents: 'export { createDesktopScene, createCatStudioPreview } from "./pet-stage.js";',
    resolveDir: path.resolve(source),
    sourcefile: "desktop-renderer.js",
  },
  outfile: path.resolve(output),
  treeShaking: true,
  bundle: true,
  platform: "neutral",
  format: "iife",
  globalName: "CatzDesktopRenderer",
  legalComments: "eof",
});
