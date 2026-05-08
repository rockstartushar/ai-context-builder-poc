/**
 * POC-grade Apex parsing: not a full AST. Skips block comments coarsely; misses inner classes.
 * @param {string} source
 * @returns {{ className: string, methods: { name: string, signature: string, line: number }[] }}
 */
export function extractApexSignatures(source) {
  const withoutBlockComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const lines = withoutBlockComments.split(/\r?\n/);

  let className = "";
  const classMatch = withoutBlockComments.match(
    /\b(?:global|public|private|protected)\s+(?:with|without)\s+sharing\s+class\s+(\w+)/i
  );
  if (classMatch) {
    className = classMatch[1];
  } else {
    const simpleClass = withoutBlockComments.match(
      /\b(?:global|public|private|protected)\s+class\s+(\w+)/i
    );
    if (simpleClass) className = simpleClass[1];
  }

  const methods = [];
  const methodRegex =
    /^\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*(global|public|private|protected)\s+(static\s+)?(virtual\s+|override\s+|abstract\s+)?([\w.<>,\s\[\]]+)\s+(\w+)\s*\(([^)]*)\)/;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const slash = line.indexOf("//");
    if (slash >= 0) line = line.slice(0, slash);
    const m = line.match(methodRegex);
    if (!m) continue;
    const visibility = m[1];
    const statik = m[2] ? "static " : "";
    const ret = (m[4] ?? "").trim().replace(/\s+/g, " ");
    const name = m[5];
    const params = (m[6] ?? "").trim();
    const signature = `${visibility} ${statik}${ret} ${name}(${params})`.replace(/\s+/g, " ").trim();
    methods.push({ name, signature, line: i + 1 });
  }

  return { className, methods };
}

/**
 * Heuristic: mention of object API names in Apex source (for linking).
 * @param {string} source
 * @param {string[]} objectApiNames
 * @returns {string[]} subset of objectApiNames found as whole-ish tokens
 */
export function findMentionedObjects(source, objectApiNames) {
  const found = new Set();
  for (const api of objectApiNames) {
    if (!api) continue;
    const re = new RegExp(`\\b${escapeRegExp(api)}\\b`);
    if (re.test(source)) found.add(api);
  }
  return [...found];
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
