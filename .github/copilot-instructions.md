## Code Copilot — repository onboarding (short)

This file tells an AI coding agent how this repository is organized, where to look first, and project-specific patterns to follow when making edits.

High-level architecture
- CLI entry: `src/index.js` — orchestrates scanning, analysis, reporting and patch generation.
- File discovery & parsing: `src/scanner.js` — uses `glob` and `jsdom` to find and parse HTML/CSS/JSX/TSX files. Key functions: `discoverFiles(root)` and `parseFile(file, content)`.
- Rules / checks: `src/analyzers.js` — contains concrete rules and `makeIssue()` helper. Current rules you can rely on: `missingAlt`, `targetBlankRel`, `missingTitle`.
- Secret redaction: `src/secretDetector.js` — simple regex-based masking used before parsing.
- Patches: `src/patchGenerator.js` — creates unified diffs (uses `diff.createPatch`) for simple fixes (currently implements alt-tag insertion).
- Output: `src/reporter.js` — human and JSON report formats. JSON shape: { timestamp, summary, issues }.

Developer workflows / commands
- Quick start: `npm install` then `npm run test-demo` (runs `node src/index.js --scan demo-app --json`).
- Scan a folder: `node src/index.js --scan <path>`
- Useful flags: `--json` (machine-readable output), `--patches` (print diffs), `--interactive` (ask clarification via `src/clarify.js`).
- Package entry and bin: `package.json` main `src/index.js`, bin `code-copilot`.

Project conventions and patterns (important for edits)
- File discovery ignores `node_modules`, `dist`, `build`. Update `scanner.discoverFiles` if adding new dirs.
- Parsers return a `parsed` object; analyzers depend on `parsed.document` (JSDOM Document) for HTML checks. When adding new rules, prefer reading from `parsed` rather than raw content.
- Issue construction: use `analyzers.makeIssue(file, line, ruleId, severity, message, data)` so `reporter` and `patchGenerator` can consume consistently.
- Line estimation: analyzers use `estimateLine(content, snippet)` to map issues to lines — keep snippet-based reporting for patches.
- Severity values live in `analyzers.js` (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) — pick appropriate level for new rules.

Integration points / extension notes
- To add a new rule:
  1. Update `src/analyzers.js` to include the new check and call `makeIssue`.
  2. If the rule should produce an automatic fix, add logic in `src/patchGenerator.js` to map issues with `ruleId` to patch edits. Patches expect `issue.data.outer` (original snippet) for replacements.
  3. Add any required tests or demo inputs under `demo-app/` and exercise with `npm run test-demo`.

Examples from this repo
- Missing alt rule (see `src/analyzers.js`): issues with `ruleId: 'missingAlt'` include `data.outer` (the image outerHTML). `patchGenerator.js` looks for those and inserts `alt="descriptive text"` as a best-effort patch.
- target=_blank rule (see `src/analyzers.js`): ruleId `targetBlankRel` recommends adding `rel="noopener noreferrer"`.
- Reporter JSON example: run `node src/index.js --scan demo-app --json` to see the exact output shape.

What the agent should do first when editing
- Open `src/index.js` then `src/scanner.js` and `src/analyzers.js` to understand the single-threaded scan -> parse -> analyze -> report flow.
- Prefer small, well-scoped changes: add a rule, then wire a minimal patch and run `npm run test-demo` to validate output.

Notes and limitations (discoverable only in code)
- Redaction is heuristic (`src/secretDetector.js`) — it masks simple API key patterns; do not rely on it for full secret safety.
- Parsers are intentionally lightweight. For robust JS/TS AST checks you'll need to add a parser (not present now).
- Patches are naive string replaces based on outerHTML. Complex DOM edits may produce incorrect diffs; prefer conservative patches.

If anything here is unclear or you want the agent to follow stricter rules (formatting, test coverage, or an expanded rule set), tell me which area to expand and I'll update this file.
