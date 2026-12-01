// Guards against text written for people being used as an identity ("stringly typed"): no code compares against the wording files, and history matches findings by what they are about, never by their sentence.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { compare } from '../dist/history.js'

/** Every TypeScript file under src/, with its text. */
function sources(folder = 'src') {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) return sources(path)
    return path.endsWith('.ts') ? [{ path, text: readFileSync(path, 'utf8') }] : []
  })
}

// COPY (src/report/copy.ts) and WORDS (src/checks/words.ts) hold every sentence the tool writes.
const WORDING = '(?:COPY|WORDS)\\.[\\w.]+(?:\\([^)]*\\))?'
const COMPARED = [
  new RegExp(`(?:===|!==|==|!=)\\s*${WORDING}`),
  new RegExp(`${WORDING}\\s*(?:===|!==|==|!=)`),
  new RegExp(`\\.(?:includes|startsWith|endsWith|indexOf|match|test)\\(\\s*${WORDING}`),
  // Comparing a sentence with something. Asking whether it is there at all (=== undefined) is fine.
  /\.(?:defect|consequence|summary|coverage|fix)\s*(?:===|!==|==|!=)(?!=)(?!\s*(?:undefined|null)\b)/,
]

test('no code decides anything by comparing against its own wording', () => {
  const found = sources().flatMap(({ path, text }) =>
    text
      .split('\n')
      .map((line, index) => ({ line, at: `${path}:${index + 1}` }))
      .filter(({ line }) => COMPARED.some((pattern) => pattern.test(line)))
      .map(({ at, line }) => `${at}  ${line.trim()}`),
  )
  assert.deepEqual(found, [])
})

test('the guard itself catches a comparison against wording, and lets a presence check through', () => {
  const matches = (line) => COMPARED.some((pattern) => pattern.test(line))
  const bad = [
    'if (note === COPY.nothingToVerify)',
    'notes.includes(COPY.reviewFailed(why))',
    'a.defect === b.defect',
  ]
  for (const line of bad) assert.ok(matches(line), line)
  const fine = ['found.coverage === undefined ? {} : x', 'if (finding.fix !== null) return']
  for (const line of fine) assert.ok(!matches(line), line)
})

test('history matches findings by what they are about, never by their sentence', () => {
  const finding = (defect) => ({
    id: 'F1',
    invariant: 'label-parity',
    kind: 'deterministic',
    severity: 'medium',
    location: 'line 1',
    defect,
    consequence: '',
    key: 'Billing → #payments',
  })
  const run = (defect, timestamp) => ({
    tool: 'FLOWIE',
    target: 'x.html',
    timestamp,
    tool_version: '1',
    engine: 'code',
    checks: [{ rule: 'label-parity', status: 'failed' }],
    findings: [finding(defect)],
  })
  const since = compare(
    run('Tab "Billing" opens "Payments".', 'a'),
    run('Completely new words.', 'b'),
  )
  assert.deepEqual([since.fixed.length, since.added.length, since.still], [0, 0, 1])
  // Two different problems that happen to be described in the same words are still two.
  const other = run('Tab "Billing" opens "Payments".', 'b')
  other.findings[0].key = 'Team → #members'
  const apart = compare(run('Tab "Billing" opens "Payments".', 'a'), other)
  assert.deepEqual([apart.fixed.length, apart.added.length, apart.still], [1, 1, 0])
})
