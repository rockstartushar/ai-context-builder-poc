# AI Context Builder — POC Implementation Spec

This document defines the whole POC implementation and includes a **step-by-step checklist** for building, validating, and demoing.

---

## 1. POC purpose (one sentence)

**Prove** that from **Salesforce + Git + Jira** you can **automatically assemble grounded context** (stored as files), and **Cursor** can use it to produce work that **matches real schema and repo reality** for a **demo scenario**.

---

## 2. In scope vs out of scope

| In scope (POC) | Out of scope (POC) |
|------------------|---------------------|
| Cursor as consumer; Markdown (+ optional JSON) artifacts | ChatGPT/Claude web UIs, enterprise SSO for AI |
| **Allowlisted** Salesforce metadata + a few Apex classes | Full org metadata |
| `sf` CLI retrieve to a temp folder | Tooling API–driven live IDE integration |
| XML → structured JSON for Custom Objects (fields: name, type, referenceTo) | Every metadata type (Flows, LWCs, etc.) unless you add 1 type for demo |
| Regex/light parse for Apex **method/class signatures** | Full Apex AST / compiler |
| Simple **dependency linking** (string heuristics + optional YAML overrides) | Perfect reference resolution |
| **One** Jira issue by key (REST or manual export path) | Full Jira program / portfolio |
| **Git**: current branch, recent commits, **changed files** vs main | Full code intelligence / blame graphs |
| **Single assembled** `final-context.md` (+ `context-bundle.json`) | Vector DB, embedding pipeline, RAG server |
| Token estimate logged (e.g. Claude tokenizer) | Exact cross-model token parity |
| Basic **fflib/org standards** stub (placeholder until team provides samples) | Complete fflib corpus |

---

## 3. Success criteria (binary)

1. **One command** (e.g. `npm run context:build` or `node build-context.js`) runs end-to-end without manual copy-paste of XML/Apex/Jira text.
2. Output includes **ground truth** from org: at minimum **field catalog** for allowlisted objects + **signatures** for allowlisted Apex.
3. Output includes **Jira** slice for a configured issue key (summary, description, acceptance criteria if present).
4. Output includes **Git** slice: branch name, last N commits one-liners, list of files changed vs default branch (or vs merge-base).
5. **`final-context.md`** is produced and its **token count** is printed (and optionally size in KB).
6. **Demo scenario**: For a predefined intent string (e.g. “Extend Invoice tax calculation in batch”), a developer using Cursor with this context **does not** introduce fields/objects that **don’t exist** in the extracted schema (spot-check against JSON).

**Stretch (optional):** A second command or git hook rebuilds **Git + Jira** slice quickly without full org retrieve.

---

## 4. High-level architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Salesforce │     │    Git      │     │    Jira     │
│  (sandbox)  │     │   (clone)   │     │   (Cloud)   │
└──────┬──────┘     └──────┬──────┘     └──────┬──────┘
       │ retrieve           │ diff/log          │ REST / export
       ▼                    ▼                   ▼
┌──────────────────────────────────────────────────────┐
│              Extractors (Node.js)                      │
│  orgExtractor | apexSigExtractor | jiraFetcher |    │
│  gitExtractor                                          │
└──────────────────────────┬─────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────┐
│              Normalizers → unified JSON model         │
└──────────────────────────┬─────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────┐
│              linkContext() → poc-graph.json           │
└──────────────────────────┬─────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────┐
│         assemble / prune → context-bundle.json        │
│         renderMarkdown() → final-context.md           │
│         tokenEstimate() → stdout                       │
└──────────────────────────────────────────────────────┘
                           ▼
                    Cursor @ files / rules
```

---

## 5. Repository layout (POC)

```
ai-context-builder/
├── package.json
├── README.md
├── config/
│   ├── poc.config.yaml          # org alias, allowlists, Jira key, paths
│   └── links.override.yaml      # optional manual edges
├── scripts/
│   ├── retrieve-org.mjs
│   ├── parse-objects.mjs
│   ├── parse-apex-sigs.mjs
│   ├── fetch-jira.mjs
│   ├── git-snapshot.mjs
│   ├── link-context.mjs
│   ├── assemble-context.mjs
│   └── lib/
│       ├── xml-fields.js
│       ├── apex-regex.js
│       ├── templates.js
│       └── token-count.js
├── output/                     # gitignored
│   ├── extracted/
│   ├── poc-graph.json
│   ├── context-bundle.json
│   └── final-context.md
└── .temp/                      # gitignored — sf retrieve target
```

---

## 6. Configuration contract (`poc.config.yaml`)

- **Salesforce**: org alias or username; metadata members list (`CustomObject:…`, `ApexClass:…`).
- **Paths**: repo root for Git; default branch (`main` / `develop`).
- **Jira**: `issueKey`; base URL; auth via env (`JIRA_EMAIL`, `JIRA_API_TOKEN` or PAT).
- **Limits**: soft token budget for assembled output; max commits; max diff files.
- **Standards**: path to small `standards/` snippets (fflib placeholder).

---

## 7. Component specs (summary)

| Component | Responsibility | Key output |
|-----------|----------------|------------|
| `retrieve-org.mjs` | `sf project retrieve` → `.temp/sf` | Files on disk |
| `parse-objects.mjs` | XML parser for `*.object-meta.xml` | `objects.json` (fields: name, type, referenceTo) |
| `parse-apex-sigs.mjs` | Regex/light parse for class/method signatures | `apex.json` |
| `fetch-jira.mjs` | Jira REST or file fallback | `jira.json` |
| `git-snapshot.mjs` | Branch, log, diff names vs base | `git.json` |
| `link-context.mjs` | Heuristics + YAML overrides | `poc-graph.json` |
| `assemble-context.mjs` | Prune + Markdown + bundle + tokens | `final-context.md`, `context-bundle.json` |

### Pruning (token-aware)

- Always include: Jira, Git, standards stub.
- From graph: expand from intent keywords or seed ids; cap depth and node count.
- Full field lists only for included objects.

---

## 8. Cursor integration (POC)

- Developers `@`-reference `output/final-context.md` or use a project rule pointing at `output/`.
- Optional: `.cursor/rules/poc-context.mdc` instructing the agent to read `final-context.md` before Salesforce changes.

---

## 9. Security & hygiene

- `.gitignore`: `.temp/`, `output/`, `.env`
- Secrets via env only; never log tokens.
- Do not commit retrieved metadata or secrets.

---

## 10. Testing plan (POC)

| Test | Method |
|------|--------|
| Retrieve works | Script against sandbox; `.temp` non-empty |
| Parser works | Unit test fixture `.object-meta.xml` → expected JSON |
| Assembly deterministic | Same config → same bundle (minus timestamps if any) |
| Token budget | Large allowlist; verify pruning and caps |
| Hallucination spot-check | Generated Apex vs `objects.json` field names |

---

## 11. Stakeholder message

**POC delivers** a repeatable pipeline and **one integrated artifact** (ticket + repo + org truth) for Cursor. Full org metadata, every integration, and “all AI tools” is **Phase 2+**.

---

## 12. Step-by-step checklist

Use this as the execution order for the POC. Check boxes as you complete each item.

### Phase A — Project foundation

- [ ] Create repo folder structure (`config/`, `scripts/`, `scripts/lib/`, `output/`, `.temp/`).
- [ ] Initialize `package.json` (Node LTS); add dependencies: XML parser (`fast-xml-parser` or similar), YAML loader, optional `@anthropic-ai/tokenizer` (or chosen tokenizer).
- [ ] Add `.gitignore` for `.temp/`, `output/`, `.env`, `node_modules/`.
- [ ] Add `config/poc.config.yaml` with placeholders (org alias, allowlist, Jira key, git repo path, default branch).
- [ ] Add optional `config/links.override.yaml` with commented example edges.
- [ ] Document required env vars (`.env.example`): Jira, any Salesforce auth notes (CLI login).

### Phase B — Salesforce retrieve & parse

- [ ] Implement `retrieve-org.mjs`: invoke `sf project retrieve` to `.temp/sf` using config allowlist; fail with clear errors on auth/network.
- [ ] Implement object XML extraction: glob `**/objects/**/*.object-meta.xml`, parse with real XML library.
- [ ] Output `output/extracted/objects.json` with fields: `name`, `type`, `referenceTo` per object.
- [ ] Add one **fixture** XML + unit test for parser (optional but recommended).

### Phase C — Apex signatures

- [ ] Implement `parse-apex-sigs.mjs` for allowlisted classes under retrieve path (or mirror path in config).
- [ ] Output `output/extracted/apex.json` with class-level method signatures (POC-grade regex documented).
- [ ] Document limitations (comments, strings, inner classes) in README or code comment.

### Phase D — Jira & Git

- [ ] Implement `fetch-jira.mjs`: REST `GET issue/{key}`; map summary, description, key metadata; handle ADF/plain text simply for POC.
- [ ] Add fallback: read issue JSON from `JIRA_EXPORT_PATH` if API unavailable.
- [ ] Implement `git-snapshot.mjs`: branch, last N commits (`oneline`), changed files vs merge-base with default branch from config.
- [ ] Output `output/extracted/jira.json` and `output/extracted/git.json`.

### Phase E — Linking & graph

- [ ] Implement `link-context.mjs`: build nodes (objects, classes, issue, repo); auto edges from `referenceTo`, Apex text mentions vs object API names.
- [ ] Merge edges from `links.override.yaml`.
- [ ] Output `output/poc-graph.json` (nodes + edges schema agreed and stable).

### Phase F — Assembly & tokens

- [ ] Implement `assemble-context.mjs`: load all JSON + standards stub; accept `--intent "..."` or config field.
- [ ] Implement pruning: intent/seed-based subgraph + caps; always include Jira + Git + standards.
- [ ] Render `output/final-context.md` with clear sections (Intent, Jira, Git, Schema, Apex, Graph summary, Cursor usage).
- [ ] Emit `output/context-bundle.json` structured mirror.
- [ ] Run tokenizer on final Markdown; `console.log` token count (and optional KB size).

### Phase G — Orchestration & Cursor

- [ ] Add root script / npm script `context:build` that runs phases in order (retrieve → parse → jira → git → link → assemble).
- [ ] Add README section: prerequisites (`sf` CLI logged in, Node, git repo path), one command to build, where outputs live.
- [ ] Optional: add `.cursor/rules/poc-context.mdc` or doc snippet for `@final-context.md`.
- [ ] Optional: `context:fast` script — Git + Jira + assemble only (skip retrieve) for quick iteration.

### Phase H — Validation & demo

- [ ] Run full pipeline against sandbox; confirm all output files exist.
- [ ] Verify token log is reasonable vs budget in config.
- [ ] Run **demo scenario** in Cursor with `@final-context.md`: verify no invented fields vs `objects.json`.
- [ ] Capture **screenshot or short recording** of one successful run (optional, for stakeholders).
- [ ] List **known gaps** for Phase 2 (full metadata, better Apex AST, vector search, etc.).

### Phase I — Handoff

- [ ] Walkthrough with senior: refresh strategy (on-demand org + frequent Git/Jira).
- [ ] Hand off standards slot to team (replace stub with golden fflib snippets when ready).
- [ ] Close POC checklist or archive with date and demo outcome.

---

## Document history

| Version | Date | Notes |
|---------|------|--------|
| 1.0 | — | Initial POC spec + checklist |
