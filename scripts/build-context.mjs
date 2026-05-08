#!/usr/bin/env node
/**
 * Orchestrates full POC pipeline: retrieve → parse → Jira → Git → link → assemble.
 * Use `--fast` to skip Salesforce retrieve (requires existing `.temp/sf`).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { resolveFromRoot } from "./lib/config-loader.mjs";

const argv = process.argv.slice(2);
const fast = argv.includes("--fast");

function pullArg(flag) {
  const i = argv.indexOf(flag);
  if (i >= 0 && argv[i + 1]) return argv[i + 1];
  return null;
}

const config = pullArg("--config");
const intent = pullArg("--intent");

const nodeExec = process.execPath;

function runScript(rel, extraArgs = []) {
  const script = resolveFromRoot("scripts", rel);
  const args = [script];
  if (config) {
    args.push("--config", config);
  }
  args.push(...extraArgs);
  const r = spawnSync(nodeExec, args, {
    stdio: "inherit",
    shell: false,
    env: process.env,
  });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}

const retrieveRoot = resolveFromRoot(".temp", "sf");
if (fast && !fs.existsSync(retrieveRoot)) {
  console.error(
    `--fast requires existing ${retrieveRoot}. Run full context:build once without --fast.`
  );
  process.exit(1);
}

if (!fast) {
  runScript("retrieve-org.mjs");
}

runScript("parse-objects.mjs");
runScript("parse-apex-sigs.mjs");
runScript("fetch-jira.mjs");
runScript("git-snapshot.mjs");
runScript("link-context.mjs");

const assembleExtra = [];
if (intent) {
  assembleExtra.push("--intent", intent);
}
runScript("assemble-context.mjs", assembleExtra);

console.log("\ncontext:build complete.");
