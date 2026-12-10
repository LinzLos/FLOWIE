# FLOWIE — working notes for Claude

FLOWIE is a versioned, LLM-native UX-flow critique script. `manifest.json`
points at the current version and at the report contract.

## Reports MUST follow the contract

Every FLOWIE report — from `flowie-check` or a manual run —
**must conform to [`REPORT-CONTRACT.md`](REPORT-CONTRACT.md)**. That file is the
single source of truth for the output shape (envelope, finding fields, the
required `deterministic` vs `judgment` mark, severity scale, and the three body
sections + coverage). Do not emit freeform report prose. If you are asked to
run FLOWIE or produce a FLOWIE report in this repo, read `REPORT-CONTRACT.md`
first and emit to it.

## Structure

- `scripts/versions/` — the versioned critique script; `manifest.json` points at current.
- `REPORT-CONTRACT.md` — the required report shape (machine JSON + human render).
- `cases/` — regression cases (named contradiction + input + expected + provenance); the scoreboard proves each version against the last.
- `operator/` — `SECURITY.md` (the read-only and injection posture for the code checks and the AI review) and saved reports.
- `src/`, `test/` — `flowie-check`, the command-line tool: code checks by default, the AI review as a switch. `npm run check` must pass.

## Conventions

- Commit messages carry **no** AI-attribution trailer (no `Co-Authored-By`, no "Generated with").
- Versions are immutable snapshots; changes ship as a new version + CHANGELOG entry.
- The script is checked by `npm run check` (`test/script.test.mjs`): the `.xml` and `.txt` match, it is
  well-formed XML, it names the same rules as `src/report/rules.ts`, and it names everything each rule's
  `catches` list says code catches. Script and code move in lockstep: one release changes both.

## Releasing flowie-check

AI tools change fast, so the commands FLOWIE names go stale. Check them at every release.

1. `npm run check` passes (it includes the script checks).
2. **AI tool commands.** Run each tool's own `--help` and confirm the read-only command still works as
   written in both places: the README ("Add your AI agent's review") and `operator/SECURITY.md`. (The
   `--help` text in `src/cli.ts` names no tool; it links to the README, so check that link still works.)
   Update the "checked … in <month>" line in the README and SECURITY.md.
3. **Agent detection.** In each AI tool, run `env` and see which set `AI_AGENT` (or `AGENT`). Update the
   dated note in `src/review/inside-agent.ts`.
4. **CHANGELOG.** Turn `## Unreleased` into `## flowie-check [x.y.z] — <date>`, and set the same version
   in `package.json`.
5. `npm publish --dry-run` lists only what the tool needs.
6. On Lindsay's say: merge to main (a merge commit). Then, as a separate step, confirm the pull request
   is MERGED and `package.json` on main has the new version; only then tag the merge commit
   `flowie-check-vx.y.z` and push the tag.
7. The tag starts `.github/workflows/publish.yml`, which waits for Lindsay: she approves it in GitHub
   (the run's "Review deployments"). It runs the checks again and stages the package, with no npm
   login, and with a provenance statement. If it fails, read its log.
7a. The staged version goes live only when Lindsay approves it on npmjs.com (the package's Staged
   Packages tab, with her two-factor code), after npm's malware scan. Rejecting it publishes nothing.
8. Cold run: `npx flowie-check@x.y.z` on a test page, from a fresh folder outside the repo.
