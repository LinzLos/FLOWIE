// Runs the code checks on every test page and compares the report with a saved one, so a change that alters any finding is caught.
// Run with `npm test` (after a build). To accept a deliberate change: UPDATE=1 npm test, then read the diff before committing.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkFile, checkFiles } from '../dist/checks/run.js'
import { renderReport } from '../dist/report/render.js'

const PAGES = {
  'case-004-label-parity': 'cases/004-label-parity/input.html',
  'case-005-count-parity': 'cases/005-count-parity/input.html',
  'case-008-enumeration-order': 'cases/008-enumeration-order/input.html',
  'menu-order': 'examples/pages/menu-order.html',
  'empty-links': 'examples/pages/empty-links.html',
  'rendered-as-file': 'examples/pages/rendered.html',
  clean: 'test/pages/clean.html',
  'close-label': 'test/pages/close-label.html',
  'left-out-section': 'test/pages/left-out-section.html',
  'section-labels': 'test/pages/section-labels.html',
  'plain-list': 'test/pages/plain-list.html',
  'edge-cases': 'test/pages/edge-cases.html',
}
const WHEN = '2026-01-01T09:00:00+00:00'

/** The report without the three things that change for reasons other than the checks: the time, the script version and the tool's version. */
function stable(report) {
  const blank = { timestamp: '', script_version: '', tool_version: '' }
  return JSON.stringify({ ...report, ...blank }, null, 2) + '\n'
}

for (const [name, page] of Object.entries(PAGES)) {
  test(`${name}: the report matches the saved one`, () => {
    const report = checkFile(page, page, WHEN)
    const saved = `test/expected/${name}.json`
    if (process.env.UPDATE || !existsSync(saved)) writeFileSync(saved, stable(report))
    assert.equal(stable(report), readFileSync(saved, 'utf8'))
  })

  test(`${name}: the report page renders and escapes what it shows`, () => {
    const html = renderReport(checkFile(page, page, WHEN))
    assert.match(html, /<main class="report-page">/)
    assert.doesNotMatch(html, /undefined|\[object Object\]/)
  })
}

test('two runs of the same page give the same report', () => {
  const page = PAGES['case-004-label-parity']
  assert.deepEqual(checkFile(page, page, WHEN), checkFile(page, page, WHEN))
})

test('case 004 leaves the matching "Security" tab alone', () => {
  const page = PAGES['case-004-label-parity']
  const defects = checkFile(page, page, WHEN).findings.map((finding) => finding.defect)
  assert.deepEqual(defects, ['Tab "Billing" opens "Payments".', 'Tab "Team" opens "Members".'])
})

test('a menu written as a plain list is checked, and links inside sentences are not a menu', () => {
  const page = PAGES['plain-list']
  const report = checkFile(page, page, WHEN)
  assert.deepEqual(
    report.findings.map((finding) => finding.defect),
    ['Link "Billing" opens "Payments".', 'Link "Team" opens "Members".'],
  )
  const order = report.checks.find((result) => result.rule === 'indexed-order')
  assert.equal(
    order.checked.length,
    2,
    'the list menu and the tab row; no sentence or bullet is a menu',
  )
})

test('several pages in one run give one report with every finding tied to its page', () => {
  const pages = [
    'examples/pages/menu-order.html',
    'examples/pages/empty-links.html',
    'examples/pages/rendered.html',
  ]
  const report = checkFiles(pages, WHEN)
  const saved = 'test/expected/several-pages.json'
  if (process.env.UPDATE || !existsSync(saved)) writeFileSync(saved, stable(report))
  assert.equal(stable(report), readFileSync(saved, 'utf8'))
  assert.equal(report.target, 'examples/pages')
  assert.deepEqual(report.pages, pages)
  assert.ok(report.findings.every((finding) => pages.includes(finding.page)))
  assert.match(report.coverage, /Nothing to check on: examples\/pages\/rendered\.html\./)
  assert.deepEqual(report.unchecked, ['examples/pages/rendered.html'])
  const html = renderReport(report)
  assert.match(html, /Files: examples\/pages · 3 files/)
  assert.match(html, /Files with nothing to check/)
  assert.doesNotMatch(html, /Files with no problems/)
})

test('case 008: both order defects are caught, with the arithmetic, and the correct table is left alone', () => {
  const page = PAGES['case-008-enumeration-order']
  const report = checkFile(page, page, WHEN)
  assert.deepEqual(
    report.findings.map((finding) => [finding.invariant, finding.defect]),
    [
      ['enumeration-order', '"Inflow vs. Outflow" shows them as Outflow, Inflow.'],
      [
        'operand-order',
        '"Net flow = inflow − outflow", but Outflow is shown before Inflow. Read in that order it gives −16, not the +16 shown.',
      ],
    ],
  )
  assert.ok(report.findings.every((finding) => !/Received|Cleared/.test(finding.defect)))
})

test('app routes are not missing sections, a styled part of a word is not a new word, and decimals subtract', () => {
  const page = PAGES['edge-cases']
  const report = checkFile(page, page, WHEN)
  assert.deepEqual(
    report.findings.map((finding) => finding.defect),
    [
      '"Remaining = budget − spent", but Spent is shown before Budget. Read in that order it gives −0.2, not the +0.2 shown.',
    ],
  )
})

test('the two order rules find nothing on any page written for another rule', () => {
  for (const [name, page] of Object.entries(PAGES)) {
    if (name === 'case-008-enumeration-order' || name === 'edge-cases') continue
    const rules = checkFile(page, page, WHEN).findings.map((finding) => finding.invariant)
    assert.ok(!rules.includes('enumeration-order') && !rules.includes('operand-order'), name)
  }
})

const run = (...args) =>
  spawnSync('node', ['dist/cli.js', ...args, '--out', mkdtempSync(join(tmpdir(), 'flowie-test-'))])

test('exit code: 1 when a check fails, 0 when none do', () => {
  assert.equal(run(PAGES['case-005-count-parity']).status, 1)
  assert.equal(run(PAGES.clean).status, 0)
})

test('exit code: 2 when there is nothing it can read, or the command is wrong', () => {
  assert.equal(run('no-such-file.html').status, 2)
  assert.equal(run('README.md').status, 2)
  assert.equal(run(PAGES.clean, '--nonsense').status, 2)
  assert.equal(spawnSync('node', ['dist/cli.js', PAGES.clean, '--out']).status, 2)
})

test('a page with nothing to check is not a pass, unless that is expected', () => {
  const empty = PAGES['rendered-as-file']
  assert.equal(run(empty).status, 2)
  assert.equal(run(empty, '--allow-empty').status, 0)
  const report = checkFile(empty, empty, WHEN)
  assert.match(report.coverage, /a script builds the page/)
  assert.match(renderReport(report), /Nothing to check/)
})

test('the report says what was read, with counts', () => {
  const page = PAGES['case-005-count-parity']
  assert.equal(
    checkFile(page, page, WHEN).coverage,
    'Read 1 file: input.html. Found 1 menu or tab strip, 6 links and 5 headings.',
  )
})

test('one file typed two ways is one page with one history', () => {
  const out = mkdtempSync(join(tmpdir(), 'flowie-test-'))
  const typed = (path) =>
    spawnSync('node', ['dist/cli.js', path, '--out', out], { encoding: 'utf8' })
  assert.doesNotMatch(typed('test/pages/plain-list.html').stdout, /Since last run/)
  assert.match(
    typed('./test/pages/../pages/plain-list.html').stdout,
    /Since last run: 0 fixed · 0 new/,
  )
})

test('a label that is close to its heading is a warning that names the extra words; a different one is an error', () => {
  const html = `<!doctype html><html><body>
<nav class="tabs" aria-label="Settings"><a href="#a">Billing</a> <a href="#b">About</a> <a href="#c">Simple pricing</a> <a href="#d">Team</a></nav>
<section id="a"><h2>Payments</h2></section><section id="b"><h2>About us</h2></section>
<section id="c"><h2>Pricing</h2></section><section id="d"><h2>team</h2></section></body></html>`
  const folder = mkdtempSync(join(tmpdir(), 'flowie-test-'))
  const page = join(folder, 'labels.html')
  writeFileSync(page, html)
  const { findings } = checkFile(page, page, WHEN)
  assert.deepEqual(
    findings.map((finding) => `${finding.severity} ${finding.defect}`),
    [
      'medium Tab "Billing" opens "Payments".',
      'low Tab "About" opens "About us", which adds "us".',
      'low Tab "Simple pricing" opens "Pricing", which drops "Simple".',
    ],
  )

  const run = (...flags) =>
    spawnSync('node', ['dist/cli.js', page, ...flags, '--out', folder], { encoding: 'utf8' })
  assert.match(
    run().stdout,
    /3 problems \(1 error, 2 warnings\)[\s\S]*Failed: code found 1 error and 2 warnings/,
  )
})

test('warnings alone pass, are said in the verdict, and fail only with --strict', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-test-'))
  const run = (...flags) =>
    spawnSync('node', ['dist/cli.js', PAGES['close-label'], ...flags, '--out', folder], {
      encoding: 'utf8',
    })
  const plain = run()
  assert.equal(plain.status, 0)
  assert.match(plain.stdout, /! Passed with 1 warning/)
  assert.match(plain.stdout, /Rules: 1 with warnings · 3 passed/)
  const strict = run('--strict')
  assert.equal(strict.status, 1)
  assert.match(strict.stdout, /Failed: 1 warning, and --strict makes warnings fail/)
  const html = readFileSync(join(folder, 'report.html'), 'utf8')
  assert.match(html, /banner-warn[\s\S]*1 warning/)
  assert.match(html, /tag tag-warn">Warning</)
})

test("a menu entry matches the short label shown above its section's heading", () => {
  const page = PAGES['section-labels']
  const { findings } = checkFile(page, page, WHEN)
  assert.deepEqual(
    findings.map((finding) => finding.defect),
    ['Link "THE OUTCOME" opens "What shipped.".'],
  )
})

test('a word with an apostrophe is one word: "Don\'t" is not "Don" and "t"', async () => {
  const { compareLabel } = await import('../dist/checks/label-parity.js')
  assert.deepEqual(compareLabel("Don't panic", "Don't panic now"), {
    kind: 'partial',
    extra: ['now'],
  })
  assert.deepEqual(compareLabel('Don’t panic', 'don’t PANIC'), { kind: 'same' })
})
