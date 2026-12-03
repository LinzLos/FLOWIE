# FLOWIE — working notes for Claude

FLOWIE is a versioned, LLM-native UX-flow critique script. `manifest.json`
points at the current version and at the report contract.

## Reports MUST follow the contract

Every FLOWIE report — from `flowie-check`, the `flowie` subagent, or a manual run —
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
- `.claude/agents/flowie.md` — the read-only `flowie` operator subagent.
- `operator/` — `SECURITY.md` (the read-only and injection posture for the code checks and the AI review) and saved reports.
- `src/`, `test/` — `flowie-check`, the command-line tool: code checks by default, the AI review as a switch. `npm run check` must pass.

## Conventions

- Commit messages carry **no** AI-attribution trailer (no `Co-Authored-By`, no "Generated with").
- Versions are immutable snapshots; changes ship as a new version + CHANGELOG entry.
- Run `scripts/check_parity.sh` before cutting a release (the `.xml` and `.txt` must match).

## Releasing flowie-check

AI tools change fast, so the commands FLOWIE names go stale. Check them at every release.

1. `scripts/check_parity.sh` and `npm run check` pass.
2. **AI tool commands.** Run each tool's own `--help` and confirm the read-only command still works as
   written in all three places: the README ("Add your AI agent's review"), `operator/SECURITY.md`, and
   the `--help` text in `src/cli.ts`. Update the "checked … in <month>" line in the README and SECURITY.md.
3. **Agent detection.** In each AI tool, run `env` and see which set `AI_AGENT` (or `AGENT`). Update the
   dated note in `src/review/inside-agent.ts`.
4. **CHANGELOG.** Turn `## Unreleased` into `## flowie-check [x.y.z] — <date>`, and set the same version
   in `package.json`.
5. `npm publish --dry-run` lists only what the tool needs.
6. On Lindsay's say: merge to main (a merge commit), tag `flowie-check-vx.y.z`, push the tag.
7. Lindsay publishes with `npm publish` (`npm login` first if it says 401 or 404).
8. Cold run: `npx flowie-check@x.y.z` on a test page, from a fresh folder outside the repo.
