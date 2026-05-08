#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadPocConfig, resolveFromRoot } from "./lib/config-loader.mjs";

function parseArg(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return null;
}

function git(gitRoot, args) {
  const r = spawnSync("git", args, {
    cwd: gitRoot,
    encoding: "utf8",
    shell: false,
  });
  if (r.error) throw r.error;
  return { status: r.status ?? 0, stdout: r.stdout?.trim() ?? "", stderr: r.stderr?.trim() ?? "" };
}

const configPath = parseArg("--config");
const config = loadPocConfig(configPath || undefined);
const relRoot = config.paths?.gitRepoRoot ?? ".";
const defaultBranch = config.paths?.defaultBranch ?? "main";
const maxCommits = config.limits?.maxCommits ?? 20;
const maxChangedFiles = config.limits?.maxChangedFiles ?? 200;

const gitRoot = path.isAbsolute(relRoot) ? relRoot : resolveFromRoot(relRoot);

if (!fs.existsSync(path.join(gitRoot, ".git"))) {
  console.warn(`No .git at ${gitRoot}; writing placeholder git.json.`);
  writeOut({
    repoRoot: path.relative(resolveFromRoot("."), gitRoot) || ".",
    branch: "",
    commits: [],
    changedFilesVsDefault: [],
    error: "Not a git repository",
  });
  process.exit(0);
}

const branchRes = git(gitRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
const branch = branchRes.status === 0 ? branchRes.stdout : "";

let base = "";
for (const candidate of [defaultBranch, `origin/${defaultBranch}`]) {
  const mb = git(gitRoot, ["merge-base", "HEAD", candidate]);
  if (mb.status === 0 && mb.stdout) {
    base = mb.stdout;
    break;
  }
}

const logRes = git(gitRoot, ["log", `-${maxCommits}`, "--oneline"]);
const commits = logRes.status === 0
  ? logRes.stdout.split("\n").filter(Boolean).map((line) => {
      const space = line.indexOf(" ");
      return space > 0
        ? { hash: line.slice(0, space), subject: line.slice(space + 1) }
        : { hash: line, subject: "" };
    })
  : [];

let changedFilesVsDefault = [];
if (base) {
  const diffRes = git(gitRoot, ["diff", "--name-only", `${base}...HEAD`]);
  if (diffRes.status === 0) {
    changedFilesVsDefault = diffRes.stdout.split("\n").filter(Boolean).slice(0, maxChangedFiles);
  }
}

writeOut({
  repoRoot: path.relative(resolveFromRoot("."), gitRoot) || ".",
  defaultBranch,
  mergeBase: base || null,
  branch,
  commits,
  changedFilesVsDefault,
  capturedAt: new Date().toISOString(),
});

console.log(`Git snapshot: branch=${branch} commits=${commits.length} changedFiles=${changedFilesVsDefault.length}`);

function writeOut(data) {
  const outDir = resolveFromRoot("output", "extracted");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "git.json");
  fs.writeFileSync(outFile, JSON.stringify(data, null, 2), "utf8");
}
