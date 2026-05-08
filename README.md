# AI Context Builder (POC)

Assembles **Salesforce metadata truth** (retrieve + parse), **Git** snapshot, **Jira** issue text, and **org standards** snippets into `output/final-context.md` for use in **Cursor**.

## Prerequisites

- **Node.js 20+** and `npm` (install dependencies with `npm install` in this folder)
- **Salesforce CLI** (`sf`) authenticated to your sandbox: `sf org login web --alias mysandbox`
- This repo includes a minimal **`sfdx-project.json`** so `sf project retrieve` can run from the project root.
- **Git** (for repo snapshot; optional if only testing parsers)
- **Jira Cloud** API token (optional for POC; placeholders are written if unset)

## Setup

```bash
npm install
```

Copy `.env.example` to `.env` and set `JIRA_EMAIL` / `JIRA_API_TOKEN` if you want live Jira fetch. Alternatively set `JIRA_EXPORT_PATH` to a JSON file shaped like `GET /rest/api/3/issue/{key}`.

Edit **`config/poc.config.yaml`**:

- `salesforce.targetOrg`: your `sf` alias
- `salesforce.members`: metadata to retrieve (`CustomObject:…`, `ApexClass:…`)
- `jira.baseUrl`, `jira.issueKey`
- `paths.gitRepoRoot` (often `.` for this repo)
- `paths.defaultBranch` (used for merge-base / diff)

## Run

**Full pipeline** (retrieve from org, then parse, Jira, Git, link, assemble):

```bash
npm run context:build
```

Custom intent (overrides `config/intent/default`):

```bash
node scripts/build-context.mjs --intent "Add batch job to recalculate Invoice__c tax"
```

**Fast path** (skip `sf retrieve`; uses existing `.temp/sf`):

```bash
npm run context:fast
```

## Outputs (gitignored)

| Path | Description |
|------|-------------|
| `output/extracted/objects.json` | Parsed object fields from `.object-meta.xml` |
| `output/extracted/apex.json` | Heuristic Apex method signatures |
| `output/extracted/jira.json` | Issue summary/description |
| `output/extracted/git.json` | Branch, commits, changed files vs default branch |
| `output/poc-graph.json` | Nodes + edges for linking |
| `output/context-bundle.json` | Structured bundle for tools |
| `output/final-context.md` | **Attach this in Cursor** (`@final-context.md`) |

## Tests

```bash
npm test
```

## Caveats (POC)

- Apex signatures use **regex**, not a full AST (inner classes, tricky generics may be wrong).
- **Token count** uses `@anthropic-ai/tokenizer` when installed; otherwise ~chars/4.
- `sf project retrieve` flags vary by CLI version; if retrieve fails, check `sf project retrieve start --help` for `--output-dir` / `--target-org`.

## Optional: Cursor rule

See `.cursor/rules/poc-context.mdc` to remind the agent to read `output/final-context.md` before Salesforce edits.
