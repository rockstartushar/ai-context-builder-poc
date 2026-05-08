/**
 * @param {object} params
 */
export function renderFinalMarkdown(params) {
  const {
    intent,
    jiraSection,
    gitSection,
    schemaSection,
    apexSection,
    graphSection,
    standardsSection,
    meta,
  } = params;

  return `# AI Context Bundle (POC)

Generated: **${meta.generatedAt}**

## User intent

${intent}

---

## Jira

${jiraSection}

---

## Git snapshot

${gitSection}

---

## Salesforce schema (extracted)

${schemaSection}

---

## Apex signatures (extracted)

${apexSection}

---

## Link graph (summary)

${graphSection}

---

## Org standards (snippets)

${standardsSection}

---

## How to use in Cursor

1. In chat or Composer, attach or \`@\` reference \`output/final-context.md\`.
2. Ask for changes that **only** use fields and types listed under **Salesforce schema**.
3. Align service/domain patterns with **Org standards** when applicable.

---
*Token count (Claude tokenizer via \`@anthropic-ai/tokenizer\`, else ~chars/4): ${meta.tokenEstimate}*
`;
}
