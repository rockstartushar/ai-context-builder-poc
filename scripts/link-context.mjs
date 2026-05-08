#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { findMentionedObjects } from "./lib/apex-regex.mjs";
import { loadPocConfig, loadLinksOverride, resolveFromRoot } from "./lib/config-loader.mjs";

function parseArg(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return null;
}

const configPath = parseArg("--config");
const config = loadPocConfig(configPath || undefined);
const extractedDir = resolveFromRoot("output", "extracted");
const objectsPath = path.join(extractedDir, "objects.json");
const apexPath = path.join(extractedDir, "apex.json");
const jiraPath = path.join(extractedDir, "jira.json");

if (!fs.existsSync(objectsPath) || !fs.existsSync(apexPath)) {
  console.error("Missing objects.json or apex.json. Run parse steps first.");
  process.exit(1);
}

const objects = JSON.parse(fs.readFileSync(objectsPath, "utf8"));
const apex = JSON.parse(fs.readFileSync(apexPath, "utf8"));
const jira = fs.existsSync(jiraPath) ? JSON.parse(fs.readFileSync(jiraPath, "utf8")) : {};

const objectApiNames = Object.keys(objects);
const nodes = [];
const edges = [];
const seenNode = new Set();

function addNode(id, type, label) {
  if (seenNode.has(id)) return;
  seenNode.add(id);
  nodes.push({ id, type, label });
}

for (const name of objectApiNames) {
  addNode(`CustomObject:${name}`, "CustomObject", name);
}

for (const className of Object.keys(apex)) {
  addNode(`ApexClass:${className}`, "ApexClass", className);
}

if (jira?.key) {
  addNode(`Jira:${jira.key}`, "Jira", jira.summary || jira.key);
}

addNode("Git:repo", "Git", config.paths?.gitRepoRoot || ".");

for (const name of objectApiNames) {
  const entry = objects[name];
  for (const f of entry.fields ?? []) {
    for (const ref of f.referenceTo ?? []) {
      if (ref && objectApiNames.includes(ref)) {
        edges.push({
          source: `CustomObject:${name}`,
          target: `CustomObject:${ref}`,
          kind: "lookup",
        });
      }
    }
  }
}

for (const className of Object.keys(apex)) {
  const meta = apex[className];
  const rel = meta.sourcePath;
  if (!rel) continue;
  const abs = resolveFromRoot(rel);
  if (!fs.existsSync(abs)) continue;
  const source = fs.readFileSync(abs, "utf8");
  const mentioned = findMentionedObjects(source, objectApiNames);
  for (const obj of mentioned) {
    edges.push({
      source: `ApexClass:${className}`,
      target: `CustomObject:${obj}`,
      kind: "references",
    });
  }
}

const overrides = loadLinksOverride();
for (const e of overrides.edges ?? []) {
  const from = e.from;
  const toList = e.to ?? [];
  if (!from) continue;
  for (const to of toList) {
    edges.push({
      source: from,
      target: to,
      kind: "override",
      reason: e.reason ?? "",
    });
  }
}

const graph = {
  nodes,
  edges,
  meta: {
    generatedAt: new Date().toISOString(),
    objectCount: objectApiNames.length,
    apexClassCount: Object.keys(apex).length,
  },
};

const outFile = resolveFromRoot("output", "poc-graph.json");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(graph, null, 2), "utf8");
console.log(`Wrote graph: ${path.relative(resolveFromRoot("."), outFile)} (${nodes.length} nodes, ${edges.length} edges)`);
