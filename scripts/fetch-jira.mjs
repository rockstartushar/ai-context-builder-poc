#!/usr/bin/env node
/**
 * Fetches Jira issue via REST API or reads JIRA_EXPORT_PATH JSON fallback.
 */
import fs from "node:fs";
import path from "node:path";
import { loadPocConfig, resolveFromRoot } from "./lib/config-loader.mjs";

function parseArg(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return null;
}

/** Best-effort plain text from Jira description (string or ADF). */
export function descriptionToPlain(description) {
  if (description == null) return "";
  if (typeof description === "string") return description;
  return extractAdfText(description);
}

function extractAdfText(node) {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractAdfText).join("");
  if (typeof node === "object") {
    if (typeof node.text === "string") return node.text;
    if (node.content != null) return extractAdfText(node.content);
    return Object.values(node).map(extractAdfText).join("");
  }
  return String(node);
}

function normalizeIssue(raw, issueKey) {
  const fields = raw.fields ?? {};
  const desc = descriptionToPlain(fields.description);
  return {
    key: raw.key ?? issueKey,
    summary: fields.summary ?? "",
    description: desc,
    status: fields.status?.name ?? fields.status ?? "",
    issueType: fields.issuetype?.name ?? "",
    priority: fields.priority?.name ?? "",
    labels: fields.labels ?? [],
    rawFetchedAt: new Date().toISOString(),
  };
}

const configPath = parseArg("--config");
const config = loadPocConfig(configPath || undefined);
const baseUrl = (config.jira?.baseUrl ?? "").replace(/\/$/, "");
const issueKey = config.jira?.issueKey ?? "";

const exportPath = process.env.JIRA_EXPORT_PATH;
if (exportPath) {
  const abs = path.isAbsolute(exportPath) ? exportPath : resolveFromRoot(exportPath);
  if (!fs.existsSync(abs)) {
    console.error(`JIRA_EXPORT_PATH not found: ${abs}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(abs, "utf8"));
  const issue = normalizeIssue(raw, issueKey || raw.key);
  writeOut(issue);
  console.log(`Wrote Jira issue from export: ${issue.key}`);
  process.exit(0);
}

if (!baseUrl || !issueKey) {
  console.warn(
    "Missing jira.baseUrl or jira.issueKey; writing empty jira.json placeholder."
  );
  writeOut({
    key: issueKey || "UNKNOWN",
    summary: "",
    description: "",
    status: "",
    issueType: "",
    priority: "",
    labels: [],
    error: "Configure jira.baseUrl and jira.issueKey or set JIRA_EXPORT_PATH",
  });
  process.exit(0);
}

const email = process.env.JIRA_EMAIL;
const token = process.env.JIRA_API_TOKEN;
if (!email || !token) {
  console.warn("Missing JIRA_EMAIL or JIRA_API_TOKEN; writing placeholder jira.json.");
  writeOut({
    key: issueKey,
    summary: "",
    description: "",
    status: "",
    issueType: "",
    priority: "",
    labels: [],
    error: "Set JIRA_EMAIL and JIRA_API_TOKEN or use JIRA_EXPORT_PATH",
  });
  process.exit(0);
}

const url = `${baseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=summary,description,status,issuetype,priority,labels`;
const auth = Buffer.from(`${email}:${token}`).toString("base64");

const res = await fetch(url, {
  headers: {
    Authorization: `Basic ${auth}`,
    Accept: "application/json",
  },
});

if (!res.ok) {
  const body = await res.text();
  console.error(`Jira API ${res.status}: ${body.slice(0, 500)}`);
  process.exit(1);
}

const raw = await res.json();
const issue = normalizeIssue(raw, issueKey);
writeOut(issue);
console.log(`Fetched Jira issue: ${issue.key}`);

function writeOut(issue) {
  const outDir = resolveFromRoot("output", "extracted");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "jira.json");
  fs.writeFileSync(outFile, JSON.stringify(issue, null, 2), "utf8");
}
