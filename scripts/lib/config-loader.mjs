import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { projectRoot, resolveFromRoot } from "./paths.mjs";

/**
 * @param {string} [configPath] absolute or relative to repo root; default config/poc.config.yaml
 */
export function loadPocConfig(configPath) {
  const p = configPath
    ? path.isAbsolute(configPath)
      ? configPath
      : resolveFromRoot(configPath)
    : resolveFromRoot("config", "poc.config.yaml");
  const raw = fs.readFileSync(p, "utf8");
  return parseYaml(raw);
}

/**
 * @param {string} [pathRel] default config/links.override.yaml
 */
export function loadLinksOverride(pathRel = "config/links.override.yaml") {
  const p = resolveFromRoot(pathRel);
  if (!fs.existsSync(p)) {
    return { edges: [] };
  }
  const raw = fs.readFileSync(p, "utf8");
  return parseYaml(raw) || { edges: [] };
}

export { projectRoot, resolveFromRoot };
