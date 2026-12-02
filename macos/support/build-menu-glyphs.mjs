import { writeFile } from "node:fs/promises";
import svgpath from "svgpath";
import { menuIcons } from "../../src/pet-menu.js";

const output = process.argv[2];
if (!output) throw new Error("Pass the output path for the menu glyphs.");
const glyphs = {};
for (const [name, data] of Object.entries(menuIcons)) {
  const path = svgpath(data).abs().unshort().unarc();
  if (path.err) throw new Error(path.err);
  const commands = [];
  path.iterate(([command, ...points], _, x, y) => {
    if (command === "H") commands.push({ command: "L", points: [points[0], y] });
    else if (command === "V") commands.push({ command: "L", points: [x, points[0]] });
    else commands.push({ command, points });
  });
  glyphs[name] = commands;
}
await writeFile(output, JSON.stringify(glyphs));
