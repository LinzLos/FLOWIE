// A stand-in for an AI agent, for the tests: it reads the prompt as any agent would and prints a fixed answer, so the review path is tested with no model and no cost.
// Usage: node test/agents/stand-in.mjs <good|echo|made-up-rule|claims-code|sentences|no-report|silent|fails|killed|verify|map|half-map>
import { readFileSync, writeSync } from 'node:fs'

const prompt = readFileSync(0, 'utf8')
const kind = process.argv[2] ?? 'good'

// Like some real agents, it prints what it is doing, and the whole prompt, on its error output.
process.stderr.write(`working\n${prompt}\nSTAND-IN NOISE\n`)

const finding = (id, invariant, severity, defect) => ({
  id,
  invariant,
  kind: /^(heuristic|candidate):/.test(invariant) ? 'judgment' : 'deterministic',
  severity,
  location: 'Team tab',
  defect,
  consequence: 'A person gets stuck.',
  source: 'flowie',
  verified: true,
  fix: 'Add a way out.',
})

// Listed out of order and counted wrongly on purpose: FLOWIE sorts and counts, an agent need not get that right.
const report = {
  tool: 'FLOWIE',
  script_version: '0',
  contract_version: '1.2',
  target: 'whatever the agent thought',
  target_type: 'files',
  lens: 'all',
  timestamp: 'not a time',
  invariant_failures: 99,
  counts: { critical: 0, high: 0, medium: 0, low: 0 },
  findings: [
    finding('F1', 'heuristic:competing-actions', 'low', 'Two buttons look the same.'),
    finding('F2', 'reversible-nav', 'high', 'The "Invite" panel has no Close.'),
    finding('F3', 'candidate:unit-mix', 'medium', 'One card reads hours, the next minutes.'),
  ],
  contract: ['Every panel that opens has a way to close it.'],
  verified_clean: ['Each setting has one control.'],
  // Proof the whole prompt arrived: the script, the contract and the target.
  coverage: `Read the target. Script: ${/\[\[flowie-script [0-9a-f]{64} start\]\]/.test(prompt)}. Contract: ${/\[\[report-contract [0-9a-f]{64} start\]\]/.test(prompt)}. Target: ${/\[\[target [0-9a-f]{64} start:/.test(prompt)}.`,
}

const answers = {
  good: () => `Here is the report.\n\n\`\`\`json\n${JSON.stringify(report, null, 2)}\n\`\`\`\n`,
  // Repeats the prompt (and with it the contract's example report) before its own answer.
  echo: () => `${prompt}\n${JSON.stringify(report)}`,
  'made-up-rule': () => {
    report.findings[1].invariant = 'looks-odd'
    return JSON.stringify(report)
  },
  // Findings written as sentences, not in the finding shape.
  sentences: () => {
    report.findings = ['The Invite panel has no Close.', 'Two buttons look the same.']
    return JSON.stringify(report)
  },
  // Claims code found its findings, with keys, as a page steering an agent might ask it to.
  'claims-code': () => {
    for (const item of report.findings) Object.assign(item, { by: 'code', key: 'made up' })
    return JSON.stringify(report)
  },
  'no-report': () => 'I looked at the page and it seems fine to me.',
  silent: () => '',
  fails: () => {
    writeSync(1, 'Half an answer\n')
    process.stderr.write('Error: not signed in\n')
    process.exit(3)
  },
  killed: () => process.kill(process.pid, 'SIGKILL'),
  // Only R1 is still there; the other earlier finding is fixed.
  verify: () => {
    report.findings = [
      finding('R1', 'reversible-nav', 'high', 'The "Invite" panel still has no Close.'),
    ]
    report.verified_clean = ['R2 fixed: the cards now use one unit.']
    return JSON.stringify(report)
  },
  map: () =>
    '## Screens\n- Settings\n\n## Routes\n- Settings → Billing tab → Billing\n\n## Ways in\n- The address\n\n## Ways out\n- None found.\n\n## Dead ends\n- None found.\n\n## Not reached\n- None found.\n',
  'half-map': () => '## Screens\n- Settings\n',
}
process.stdout.write(answers[kind]())
