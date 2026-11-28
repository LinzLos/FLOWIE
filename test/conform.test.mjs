// Proves the tool's report checker (src/report/conform.ts) and the Python one (scripts/check_report.py) agree: the same reports, good and broken, get the same number of problems from both.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { conform } from '../dist/report/conform.js'
import { RULES } from '../dist/report/rules.js'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const both = () => read('examples/settings-both-report.json')

/** One report per way of breaking the contract, each made from the example that used both engines. */
const BROKEN = {
  'no target type': (r) => delete r.target_type,
  'unknown lens': (r) => (r.lens = 'x-ray'),
  'time in words': (r) => (r.timestamp = 'yesterday'),
  'unknown engine': (r) => (r.engine = 'robot'),
  'not worst first': (r) => r.findings.reverse(),
  'id used twice': (r) => (r.findings[1].id = 'F1'),
  'heuristic marked as fact': (r) => (r.findings[3].kind = 'deterministic'),
  'rule marked as opinion': (r) => (r.findings[0].kind = 'judgment'),
  'made-up rule name': (r) => (r.findings[0].invariant = 'looks-odd'),
  'severity off the scale': (r) => (r.findings[0].severity = 'huge'),
  'verified in words': (r) => (r.findings[0].verified = 'yes'),
  'finding without a consequence': (r) => delete r.findings[2].consequence,
  'wrong total': (r) => (r.invariant_failures = 9),
  'wrong counts': (r) => (r.counts.high = 3),
  'empty contract section': (r) => (r.contract = []),
  'blank coverage': (r) => (r.coverage = '  '),
  'no checks list': (r) => delete r.checks,
  'failed rule with no finding': (r) => {
    r.findings.splice(1, 1)
    r.invariant_failures = 3
    r.counts.medium = 2
  },
  'passed rule with a finding': (r) => (r.checks[0].status = 'passed'),
  'found by nobody': (r) => (r.findings[0].by = 'human'),
  'code-only with model sections': (r) => (r.engine = 'code'),
  'older contract, made-up name': (r) => {
    r.contract_version = '1.0'
    delete r.engine
    delete r.checks
    r.findings[0].invariant = 'looks-odd'
  },
}

function fixtures() {
  const list = [
    ['example, code only', read('examples/settings-report.json')],
    ['example, both', both()],
    ...readdirSync('test/expected').map((name) => [name, read(`test/expected/${name}`)]),
  ]
  for (const [name, breakIt] of Object.entries(BROKEN)) {
    const report = both()
    breakIt(report)
    list.push([name, report])
  }
  return list
}

/** How many problems the Python checker reports for each file, in the order given. */
function pythonCounts(paths) {
  const run = spawnSync('python3', ['scripts/check_report.py', ...paths], { encoding: 'utf8' })
  if (run.error) return undefined
  const counts = []
  for (const line of run.stdout.split('\n')) {
    if (/^\s+problem:/.test(line)) counts[counts.length - 1] += 1
    else if (/: (ok|FAIL) {2}target=/.test(line)) counts.push(0)
  }
  return counts
}

test('the two report checkers count the same problems in every report', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-conform-'))
  const list = fixtures()
  const paths = list.map(([, report], index) => {
    const path = join(folder, `${index}.json`)
    writeFileSync(path, JSON.stringify(report))
    return path
  })
  const python = pythonCounts(paths)
  if (!python) return t.skip('python3 is not on this machine')
  assert.equal(python.length, list.length)
  list.forEach(([name, report], index) => {
    assert.equal(conform(report).problems.length, python[index], name)
  })
})

test('the examples conform, and every broken one is caught', () => {
  assert.deepEqual(conform(read('examples/settings-report.json')).problems, [])
  assert.deepEqual(conform(both()).problems, [])
  for (const [name, breakIt] of Object.entries(BROKEN)) {
    if (name === 'older contract, made-up name') continue
    const report = both()
    breakIt(report)
    assert.notEqual(conform(report).problems.length, 0, name)
  }
})

test("the tool's rule list is the script's rule list", () => {
  const script = read('manifest.json').script.xml
  const names = [...readFileSync(script, 'utf8').matchAll(/<invariant\s+name="([^"]+)"/g)]
  assert.deepEqual(RULES.map((rule) => rule.name).sort(), names.map((match) => match[1]).sort())
})
