#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadPocConfig, resolveFromRoot } from "./lib/config-loader.mjs";
import { renderFinalMarkdown } from "./lib/templates.mjs";
import { countTokensAsync } from "./lib/token-count.mjs";

function parseArg(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return null;
}

function tokenizeIntent(text) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_]+/i)
    .filter((w) => w.length > 2);
}

function buildAdjacency(graph) {
  const adj = new Map();
  const add = (a, b) => {
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a).add(b);
  };
  for (const e of graph.edges ?? []) {
    add(e.source, e.target);
    add(e.target, e.source);
  }
  return adj;
}

function expandSubgraph(graph, seedIds, maxDepth, maxNodes) {
  const valid = new Set((graph.nodes ?? []).map((n) => n.id));
  const adj = buildAdjacency(graph);
  const visited = new Set(seedIds.filter((id) => valid.has(id)));
  let frontier = [...visited];
  let depth = 0;
  while (depth < maxDepth && visited.size < maxNodes && frontier.length) {
    const next = [];
    for (const id of frontier) {
      for (const nb of adj.get(id) ?? []) {
        if (visited.size >= maxNodes) break;
        if (!visited.has(nb) && valid.has(nb)) {
          visited.add(nb);
          next.push(nb);
        }
      }
    }
    frontier = next;
    depth += 1;
  }
  return visited;
}

function formatSchema(objects, includedObjectNames) {
  const lines = [];
  for (const name of includedObjectNames.sort()) {
    const o = objects[name];
    if (!o) continue;
    lines.push(`### ${name}`);
    const rows = (o.fields ?? []).map(
      (f) => `| ${f.name} | ${f.type} | ${(f.referenceTo ?? []).join(", ") || "—"} |`
    );
    if (rows.length) {
      lines.push("| Field | Type | referenceTo |");
      lines.push("| --- | --- | --- |");
      lines.push(...rows);
    } else {
      lines.push("_No fields extracted (check retrieve/include)._");
    }
    lines.push("");
  }
  return lines.join("\n").trim() || "_No objects in this slice._";
}

function formatApex(apex, includedClasses) {
  const lines = [];
  for (const name of includedClasses.sort()) {
    const c = apex[name];
    if (!c) continue;
    lines.push(`### ${name}`);
    lines.push(`Source: \`${c.sourcePath}\``);
    for (const m of c.methods ?? []) {
      lines.push(`- \`${m.signature}\` (line ${m.line})`);
    }
    lines.push("");
  }
  return lines.join("\n").trim() || "_No Apex classes in this slice._";
}

function formatJira(jira) {
  if (!jira || !jira.key) return "_No Jira issue configured or fetched._";
  const bits = [
    `**${jira.key}** — ${jira.summary || "_no summary_"}`,
    "",
    jira.description || "_no description_",
    "",
    `Status: ${jira.status || "—"} | Type: ${jira.issueType || "—"} | Priority: ${jira.priority || "—"}`,
  ];
  if (jira.error) bits.push("", `_Note: ${jira.error}_`);
  return bits.join("\n");
}

function formatGit(git) {
  if (!git || git.error) {
    return git?.error ? `_Git: ${git.error}_` : "_No git snapshot._";
  }
  const lines = [
    `**Branch:** ${git.branch || "—"}`,
    `**vs default (${git.defaultBranch}):** merge-base \`${git.mergeBase ?? "n/a"}\``,
    "",
    "**Recent commits:**",
  ];
  for (const c of git.commits ?? []) {
    lines.push(`- \`${c.hash}\` ${c.subject}`);
  }
  lines.push("", "**Changed files vs default:**");
  const files = git.changedFilesVsDefault ?? [];
  if (!files.length) lines.push("_None listed or could not diff._");
  else lines.push(...files.map((f) => `- \`${f}\``));
  return lines.join("\n");
}

function formatGraph(graph, includedIds) {
  const subset = (graph.edges ?? []).filter(
    (e) => includedIds.has(e.source) && includedIds.has(e.target)
  );
  const lines = subset.slice(0, 80).map((e) => `- \`${e.source}\` → \`${e.target}\` (${e.kind})`);
  if (subset.length > 80) lines.push(`_… ${subset.length - 80} more edges omitted_`);
  return lines.length ? lines.join("\n") : "_No internal edges in selected subgraph._";
}

function loadStandards(dirRel) {
  const dir = resolveFromRoot(dirRel);
  if (!fs.existsSync(dir)) return "_Standards directory missing._\n";
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md"));
  const parts = [];
  for (const f of files.sort()) {
    const body = fs.readFileSync(path.join(dir, f), "utf8");
    parts.push(`#### ${f}\n\n${body.trim()}\n`);
  }
  return parts.join("\n").trim();
}

const configPath = parseArg("--config");
const config = loadPocConfig(configPath || undefined);
const intent =
  parseArg("--intent") ?? config.intent?.default ?? "Grounded Salesforce change.";

const limits = config.limits ?? {};
const maxDepth = limits.graphMaxDepth ?? 2;
const maxNodes = limits.graphMaxNodes ?? 40;

const extractedDir = resolveFromRoot("output", "extracted");
const graphPath = resolveFromRoot("output", "poc-graph.json");

const objects = JSON.parse(fs.readFileSync(path.join(extractedDir, "objects.json"), "utf8"));
const apex = JSON.parse(fs.readFileSync(path.join(extractedDir, "apex.json"), "utf8"));
const jira = fs.existsSync(path.join(extractedDir, "jira.json"))
  ? JSON.parse(fs.readFileSync(path.join(extractedDir, "jira.json"), "utf8"))
  : {};
const git = fs.existsSync(path.join(extractedDir, "git.json"))
  ? JSON.parse(fs.readFileSync(path.join(extractedDir, "git.json"), "utf8"))
  : {};

const graph = fs.existsSync(graphPath)
  ? JSON.parse(fs.readFileSync(graphPath, "utf8"))
  : { nodes: [], edges: [] };

const kw = new Set([
  ...tokenizeIntent(intent),
  ...tokenizeIntent(jira.summary ?? ""),
  ...tokenizeIntent(jira.description ?? ""),
]);

const seeds = new Set(config.seeds ?? []);
let seedIds = [...seeds];

for (const n of graph.nodes ?? []) {
  const hay = `${n.id} ${n.label}`.toLowerCase();
  for (const w of kw) {
    if (w.length > 2 && hay.includes(w)) {
      seedIds.push(n.id);
      break;
    }
  }
}

seedIds = [...new Set(seedIds)];

let includedIds = expandSubgraph(graph, seedIds, maxDepth, maxNodes);

if (includedIds.size === 0) {
  const fallback = (graph.nodes ?? [])
    .filter((n) => n.type === "CustomObject" || n.type === "ApexClass")
    .map((n) => n.id)
    .slice(0, maxNodes);
  includedIds = new Set(fallback);
}

const includedObjects = [...includedIds]
  .filter((id) => id.startsWith("CustomObject:"))
  .map((id) => id.replace("CustomObject:", ""));
const includedApex = [...includedIds]
  .filter((id) => id.startsWith("ApexClass:"))
  .map((id) => id.replace("ApexClass:", ""));

const schemaSection = formatSchema(objects, includedObjects);
const apexSection = formatApex(apex, includedApex);
const jiraSection = formatJira(jira);
const gitSection = formatGit(git);
const graphSection = formatGraph(graph, includedIds);

const snippetsDir = config.standards?.snippetsDir ?? "standards";
const standardsSection = loadStandards(snippetsDir);

const generatedAt = new Date().toISOString();

const mdDraft = renderFinalMarkdown({
  intent,
  jiraSection,
  gitSection,
  schemaSection,
  apexSection,
  graphSection,
  standardsSection,
  meta: { generatedAt, tokenEstimate: 0 },
});

const tokens = await countTokensAsync(mdDraft);

const mdFinal = renderFinalMarkdown({
  intent,
  jiraSection,
  gitSection,
  schemaSection,
  apexSection,
  graphSection,
  standardsSection,
  meta: { generatedAt, tokenEstimate: tokens },
});

const bundle = {
  intent,
  generatedAt,
  limits: { maxDepth, maxNodes },
  included: {
    nodeIds: [...includedIds],
    objects: includedObjects,
    apexClasses: includedApex,
  },
  jira,
  git,
  objects: Object.fromEntries(includedObjects.map((n) => [n, objects[n]])),
  apex: Object.fromEntries(includedApex.map((n) => [n, apex[n]])),
  graphMeta: graph.meta ?? {},
};

const outMd = resolveFromRoot("output", "final-context.md");
const outBundle = resolveFromRoot("output", "context-bundle.json");
fs.mkdirSync(path.dirname(outMd), { recursive: true });
fs.writeFileSync(outMd, mdFinal, "utf8");
fs.writeFileSync(outBundle, JSON.stringify(bundle, null, 2), "utf8");

const kb = Buffer.byteLength(mdFinal, "utf8") / 1024;

console.log(`Wrote ${path.relative(resolveFromRoot("."), outMd)}`);
console.log(`Wrote ${path.relative(resolveFromRoot("."), outBundle)}`);
console.log(`Token count (Claude tokenizer if installed): ${tokens}`);
console.log(`Size: ${kb.toFixed(1)} KB`);
