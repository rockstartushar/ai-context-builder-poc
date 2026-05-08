#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { glob } from "glob";
import { extractFieldsFromObjectXml } from "./lib/xml-fields.mjs";
import { loadPocConfig, resolveFromRoot } from "./lib/config-loader.mjs";

function parseArg(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return null;
}

const configPath = parseArg("--config");
const config = loadPocConfig(configPath || undefined);
const retrieveRoot = resolveFromRoot(".temp", "sf");

if (!fs.existsSync(retrieveRoot)) {
  console.error(`Missing retrieve folder: ${retrieveRoot}. Run retrieve-org first or use --fast with existing .temp/sf.`);
  process.exit(1);
}

const files = await glob("**/*.object-meta.xml", {
  cwd: retrieveRoot,
  nodir: true,
});

const objects = {};
for (const rel of files) {
  const file = path.join(retrieveRoot, rel);
  const xml = fs.readFileSync(file, "utf8");
  const base = path.basename(file, ".object-meta.xml");
  const { objectName, fields } = extractFieldsFromObjectXml(xml, base);
  const key = objectName !== "Unknown" ? objectName : base;
  objects[key] = {
    sourcePath: path.relative(resolveFromRoot("."), file),
    fields,
  };
}

const outDir = resolveFromRoot("output", "extracted");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "objects.json");
fs.writeFileSync(outFile, JSON.stringify(objects, null, 2), "utf8");
console.log(`Wrote ${Object.keys(objects).length} objects → ${path.relative(resolveFromRoot("."), outFile)}`);
