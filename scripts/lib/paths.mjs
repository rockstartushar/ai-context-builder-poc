import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Project root (ai-context-builder/) */
export const projectRoot = path.resolve(__dirname, "..", "..");

export function resolveFromRoot(...segments) {
  return path.join(projectRoot, ...segments);
}
