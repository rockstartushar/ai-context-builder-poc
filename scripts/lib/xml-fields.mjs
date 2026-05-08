import { XMLParser } from "fast-xml-parser";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
});

/**
 * Normalize parser output: single field vs array.
 * @param {unknown} v
 * @returns {Record<string, unknown>[]}
 */
function asArray(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

/**
 * Extract field rows from one CustomObject `.object-meta.xml` body.
 * @param {string} xmlString
 * @param {string} objectApiName fallback if XML omits fullName on root
 */
export function extractFieldsFromObjectXml(xmlString, objectApiName = "") {
  const doc = parser.parse(xmlString);
  const root = doc.CustomObject ?? doc.customobject ?? doc;
  if (!root || typeof root !== "object") {
    return { objectName: objectApiName || "Unknown", fields: [] };
  }

  const objName =
    String((root.fullName ?? root.FullName ?? objectApiName) || "").trim() ||
    "Unknown";

  const fieldBlocks = asArray(root.fields);
  const fields = [];

  for (const block of fieldBlocks) {
    if (!block || typeof block !== "object") continue;
    const name = String(block.fullName ?? block.FullName ?? "").trim();
    if (!name) continue;
    const type = String(block.type ?? block.Type ?? "").trim() || "Unknown";
    const refRaw = block.referenceTo ?? block.ReferenceTo;
    const referenceTo = [];
    if (refRaw != null) {
      if (Array.isArray(refRaw)) {
        for (const r of refRaw) referenceTo.push(String(r).trim());
      } else {
        referenceTo.push(String(refRaw).trim());
      }
    }
    fields.push({ name, type, referenceTo });
  }

  return { objectName: String(objName), fields };
}
