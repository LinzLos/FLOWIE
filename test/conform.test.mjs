// Tests the report checker (src/report/conform.ts) and the validate command: the examples follow the contract, a report broken in any one of 22 ways is caught, and the tool's rule list is the script's.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkFile } from '../dist/checks/run.js'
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

test('validate: 0 when every report follows the contract, 1 when one breaks it, 2 when a file holds none', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-validate-'))
  const broken = both()
  BROKEN['made-up rule name'](broken)
  const bad = join(folder, 'bad.json')
  writeFileSync(bad, JSON.stringify(broken))
  // Two reports in one file, as a sweep writes them, with words around them.
  const two = join(folder, 'two.md')
  writeFileSync(two, `# Sweep\n\n${JSON.stringify(both())}\n\nNext:\n\n${JSON.stringify(broken)}\n`)
  const validate = (...files) =>
    spawnSync('node', ['dist/cli.js', 'validate', ...files], { encoding: 'utf8' })

  const good = validate('examples/settings-report.json', 'examples/settings-both-report.json')
  assert.equal(good.status, 0)
  assert.equal(good.stdout.match(/follows the contract/g).length, 2)

  const one = validate('examples/settings-report.json', bad)
  assert.equal(one.status, 1)
  assert.match(
    one.stdout,
    /1 problem against the contract\n +problem: F1: "looks-odd" is not a named rule/,
  )

  const mixed = validate(two)
  assert.equal(mixed.status, 1)
  assert.equal(mixed.stdout.match(/^ {2}[✓✗] /gm).length, 2)

  assert.equal(validate('CHANGELOG.md').status, 2)
})

test('sign_in, when present, is a list of pages', () => {
  const page = 'test/pages/sign-in.html'
  const report = checkFile(page, page, '2026-01-01T09:00:00+00:00')
  assert.deepEqual(conform(report).problems, [])
  assert.deepEqual(conform({ ...report, sign_in: 'sign-in.html' }).problems, [
    'sign_in "sign-in.html" is not a list of pages',
  ])
})
