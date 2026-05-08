import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractFieldsFromObjectXml } from "../scripts/lib/xml-fields.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(__dirname, "fixtures", "sample.object-meta.xml");

test("extractFieldsFromObjectXml parses fields and referenceTo", () => {
  const xml = fs.readFileSync(fixture, "utf8");
  const r = extractFieldsFromObjectXml(xml, "Invoice__c");
  assert.equal(r.objectName, "Invoice__c");
  assert.equal(r.fields.length, 2);
  assert.equal(r.fields[0].name, "Amount__c");
  assert.equal(r.fields[0].type, "Currency");
  assert.deepEqual(r.fields[0].referenceTo, []);
  assert.equal(r.fields[1].name, "Account__c");
  assert.deepEqual(r.fields[1].referenceTo, ["Account"]);
});
