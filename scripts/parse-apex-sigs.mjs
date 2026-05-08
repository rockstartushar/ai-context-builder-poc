#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { glob } from "glob";
import { extractApexSignatures } from "./lib/apex-regex.mjs";
import { loadPocConfig, resolveFromRoot } from "./lib/config-loader.mjs";

function parseArg(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return null;
}

function apexClassesFromMembers(members) {
  const names = [];
  for (const m of members ?? []) {
    const s = String(m);
    if (s.startsWith("ApexClass:")) names.push(s.slice("ApexClass:".length));
  }
  return names;
}

const configPath = parseArg("--config");
const config = loadPocConfig(configPath || undefined);
const retrieveRoot = resolveFromRoot(".temp", "sf");
const allow = new Set(apexClassesFromMembers(config.salesforce?.members));

if (!fs.existsSync(retrieveRoot)) {
  console.error(`Missing retrieve folder: ${retrieveRoot}`);
  process.exit(1);
}

const allCls = await glob("**/*.cls", {
  cwd: retrieveRoot,
  nodir: true,
});

const apex = {};
for (const rel of allCls) {
  const file = path.join(retrieveRoot, rel);
  const base = path.basename(file, ".cls");
  if (allow.size > 0 && !allow.has(base)) continue;
  const source = fs.readFileSync(file, "utf8");
  const sig = extractApexSignatures(source);
  const className = sig.className || base;
  apex[className] = {
    sourcePath: path.relative(resolveFromRoot("."), file),
    methods: sig.methods,
    rawCharLength: source.length,
  };
}

const outDir = resolveFromRoot("output", "extracted");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "apex.json");
fs.writeFileSync(outFile, JSON.stringify(apex, null, 2), "utf8");
console.log(`Wrote ${Object.keys(apex).length} Apex classes → ${path.relative(resolveFromRoot("."), outFile)}`);
