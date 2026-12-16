// Tells whether an AI agent, not a person, started this command, by the vendor-neutral AI_AGENT standard only.
//
// Why only the neutral standard: FLOWIE works with any agent and names none in its code (decision of
// 2026-11-28). The answer only picks which message is shown when no agent is named; it never changes
// what FLOWIE does, so an agent that does not set the variable still gets a message that works.
//
// The standard is young. Checked 2026-12-10: Claude Code 2.1.341 sets AI_AGENT; Codex 0.172.0 does not (it sets
// only its own CODEX_* names; same version as the 2026-12-06 check, so not re-run). AGENT is the standard's older name. Re-check at each release: see
// "Releasing" in CLAUDE.md. If testers need an agent that does not set it, its own marker goes here,
// dated, with where it was found.
const MARKERS = ['AI_AGENT', 'AGENT']

// The standard's "not an agent" values (github.com/agentsmd/agents.md/issues/136, read 2026-12-16).
const OFF = ['0', 'false', 'no', 'off']

/** True when the environment says an AI agent started FLOWIE. The first marker that is set decides. */
export function insideAgent(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = MARKERS.map((name) => env[name]?.trim().toLowerCase()).find(Boolean)
  return value !== undefined && !OFF.includes(value)
}
