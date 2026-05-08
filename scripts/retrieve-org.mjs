#!/usr/bin/env node
/**
 * Runs sf project retrieve into .temp/sf (see config/poc.config.yaml).
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadPocConfig, resolveFromRoot, projectRoot } from "./lib/config-loader.mjs";

function parseArg(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return null;
}

const configPath = parseArg("--config");
const config = loadPocConfig(configPath || undefined);
const targetOrg = config.salesforce?.targetOrg;
const members = config.salesforce?.members ?? [];

if (!targetOrg) {
  console.error("Missing salesforce.targetOrg in poc.config.yaml");
  process.exit(1);
}
if (!members.length) {
  console.error("Missing salesforce.members in poc.config.yaml");
  process.exit(1);
}

const outDir = resolveFromRoot(".temp", "sf");
fs.mkdirSync(outDir, { recursive: true });

/**
 * Windows: Node cannot reliably spawn `sf` / `sf.cmd` without shell (ENOENT / EINVAL).
 * Use ComSpec + `sf` so PATH matches PowerShell. Elsewhere: exec `sf` directly.
 * Set SF_CLI_PATH to a full executable path to override (any OS).
 */

const args = [
  "project",
  "retrieve",
  "start",
  "--target-org",
  targetOrg,
  "--output-dir",
  outDir,
];

for (const m of members) {
  args.push("-m", m);
}

function runSf() {
  const cliPath = process.env.SF_CLI_PATH;
  if (cliPath) {
    console.log(`Running: ${cliPath} ${args.join(" ")}`);
    try {
      execFileSync(cliPath, args, {
        cwd: projectRoot,
        stdio: "inherit",
        env: process.env,
      });
    } catch (err) {
      const code = typeof err.status === "number" ? err.status : 1;
      if (err.code === "ENOENT") {
        console.error(`SF_CLI_PATH not found: ${cliPath}`);
      } else if (err.message) {
        console.error(err.message);
      }
      process.exit(code);
    }
    return;
  }

  if (process.platform === "win32") {
    const comspec = process.env.ComSpec || "cmd.exe";
    console.log(`Running: sf ${args.join(" ")} (${comspec} /d /c)`);
    const r = spawnSync(comspec, ["/d", "/c", "sf", ...args], {
      cwd: projectRoot,
      stdio: "inherit",
      env: process.env,
      shell: false,
    });
    if (r.error) {
      console.error(r.error.message);
      process.exit(1);
    }
    if (r.status !== 0) {
      console.error(`sf retrieve exited with code ${r.status}`);
      process.exit(r.status ?? 1);
    }
    return;
  }

  console.log(`Running: sf ${args.join(" ")}`);
  try {
    execFileSync("sf", args, {
      cwd: projectRoot,
      stdio: "inherit",
      env: process.env,
    });
  } catch (err) {
    const code = typeof err.status === "number" ? err.status : 1;
    if (err.code === "ENOENT") {
      console.error(
        "Could not run `sf`. Install Salesforce CLI and ensure it is on PATH."
      );
    } else if (err.message) {
      console.error(err.message);
    }
    process.exit(code);
  }
}

runSf();

console.log(`Retrieve complete. Output: ${path.relative(resolveFromRoot("."), outDir)}`);
