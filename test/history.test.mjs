// Checks run history: every run is kept, and a run is compared with the one before it on the same target (fixed, new, still open).
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkFile } from '../dist/checks/run.js'
import { KEEP, compare, previousRun, saveRun } from '../dist/history.js'
import { renderReport } from '../dist/report/render.js'

const BEFORE = readFileSync('cases/004-label-parity/input.html', 'utf8')
// The same page after one fix (the Billing tab now opens "Billing"), one problem left alone, and one new problem.
const AFTER = BEFORE.replace('<h2>Payments</h2>', '<h2>Billing</h2>').replace(
  '</main>',
  '</main>\n  <footer><a href="#">Careers</a></footer>',
)

function twoRuns() {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-history-'))
  const page = join(folder, 'page.html')
  writeFileSync(page, BEFORE)
  const first = checkFile(page, 'page.html', '2026-01-01T09:00:00+00:00')
  saveRun(folder, first)
  writeFileSync(page, AFTER)
  const second = checkFile(page, 'page.html', '2026-01-02T09:00:00+00:00')
  return { folder, first, second }
}

test('the first run of a page has nothing to compare with', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-history-'))
  const report = checkFile('test/pages/clean.html', 'clean.html', '2026-01-01T09:00:00+00:00')
  assert.equal(previousRun(folder, report), undefined)
})

test('a later run says what was fixed, what is new and what is still open', () => {
  const { folder, second } = twoRuns()
  const since = compare(previousRun(folder, second), second)
  assert.deepEqual(
    since.fixed.map((finding) => finding.defect),
    ['Tab "Billing" opens "Payments".'],
  )
  assert.equal(since.still, 1)
  const added = second.findings.filter((finding) => since.added.includes(finding.id))
  assert.deepEqual(
    added.map((finding) => finding.defect),
    ['"Careers" link has no address.'],
  )
})

test('every run is kept, and a run of another page is never the one compared with', () => {
  const { folder, second } = twoRuns()
  saveRun(folder, second)
  saveRun(folder, checkFile('test/pages/clean.html', 'other.html', '2026-01-03T09:00:00+00:00'))
  assert.equal(readdirSync(join(folder, 'runs')).length, 3)
  const third = checkFile(join(folder, 'page.html'), 'page.html', '2026-01-04T09:00:00+00:00')
  assert.equal(previousRun(folder, third).timestamp, '2026-01-02T09:00:00+00:00')
  assert.deepEqual(compare(previousRun(folder, third), third).fixed, [])
})

test('the report page shows the comparison', () => {
  const { folder, second } = twoRuns()
  second.since = compare(previousRun(folder, second), second)
  const html = renderReport(second)
  assert.match(
    html,
    /Since the last run \(1 Jan 2026, 9:00:00 AM UTC\): 1 fixed · 1 new · 1 still open\./,
  )
  assert.match(html, /Fixed since the last run/)
  assert.match(html, /tag-info">New<\/span> &quot;Careers&quot; link has no address\./)
})

test('the report page names the time zone the run was in', () => {
  const page = 'test/pages/clean.html'
  const shown = (when) =>
    /<time [^>]*>([^<]*)<\/time>/.exec(renderReport(checkFile(page, 'clean.html', when)))[1]
  assert.equal(shown('2026-12-01T13:36:52-08:00'), '1 Dec 2026, 1:36:52 PM UTC-8')
  assert.equal(shown('2026-12-01T21:36:52+00:00'), '1 Dec 2026, 9:36:52 PM UTC')
  assert.equal(shown('2026-12-01T21:36:52Z'), '1 Dec 2026, 9:36:52 PM UTC')
  assert.equal(shown('2026-12-02T03:06:52+05:30'), '2 Dec 2026, 3:06:52 AM UTC+5:30')
  assert.equal(shown('2026-12-01'), '1 Dec 2026')
})

test('two runs in the same second never overwrite each other, whatever their targets', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-history-'))
  const when = '2026-01-01T09:00:00+00:00'
  saveRun(folder, checkFile('test/pages/clean.html', 'a.html', when))
  saveRun(folder, checkFile('test/pages/clean.html', 'b.html', when))
  saveRun(folder, checkFile('test/pages/clean.html', 'a.html', when))
  assert.equal(readdirSync(join(folder, 'runs')).length, 3)
})

test('runs are ordered by the moment they happened, not by how the time is written', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-history-'))
  // 09:30 at +02:00 is 07:30 UTC, which is before 08:00 UTC even though "09" sorts after "08".
  saveRun(folder, checkFile('test/pages/clean.html', 'a.html', '2026-01-01T09:30:00+02:00'))
  saveRun(folder, checkFile('test/pages/clean.html', 'a.html', '2026-01-01T08:00:00+00:00'))
  const next = checkFile('test/pages/clean.html', 'a.html', '2026-01-01T08:30:00+00:00')
  assert.equal(previousRun(folder, next).timestamp, '2026-01-01T08:00:00+00:00')
})

test('a finding is the same finding when only its sentence is reworded', () => {
  const { folder, first } = twoRuns()
  const reworded = structuredClone(first)
  reworded.timestamp = '2026-01-03T09:00:00+00:00'
  for (const finding of reworded.findings) finding.defect = `Reworded: ${finding.defect}`
  const since = compare(previousRun(folder, reworded), reworded)
  assert.deepEqual([since.fixed.length, since.added.length, since.still], [0, 0, 2])
})

test('every finding code makes carries what it is about, and no two on a page share it by accident', () => {
  const pages = ['cases/004-label-parity/input.html', 'examples/pages/empty-links.html']
  for (const page of pages) {
    const { findings } = checkFile(page, page, '2026-01-01T09:00:00+00:00')
    assert.ok(findings.length > 0)
    for (const finding of findings) assert.ok(finding.key, `${finding.id} has no key`)
  }
  const [billing, team] = checkFile(pages[0], pages[0], '2026-01-01T09:00:00+00:00').findings
  assert.equal(billing.key, 'Billing → #payments')
  assert.notEqual(billing.key, team.key)
})

test('a comparison across two versions of the tool says so', () => {
  const { folder, second } = twoRuns()
  const earlier = previousRun(folder, second)
  assert.equal(compare(earlier, second).checker, undefined)
  const since = compare({ ...earlier, tool_version: '0.0.9' }, second)
  assert.deepEqual(since.checker, { from: '0.0.9', to: second.tool_version })
  assert.match(renderReport({ ...second, since }), /FLOWIE itself changed since then \(0\.0\.9 to /)
})

test('a run saved before findings had identities is not compared', () => {
  const { folder, second } = twoRuns()
  const old = JSON.parse(
    readFileSync(join(folder, 'runs', readdirSync(join(folder, 'runs'))[0]), 'utf8'),
  )
  delete old.tool_version
  for (const finding of old.findings) delete finding.key
  const onlyOld = mkdtempSync(join(tmpdir(), 'flowie-history-'))
  saveRun(onlyOld, old)
  assert.equal(previousRun(onlyOld, second), undefined)
})

test('a warning that becomes an error is said to have changed, not left as still open', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-history-'))
  const page = join(folder, 'page.html')
  const close = readFileSync('test/pages/close-label.html', 'utf8')
  writeFileSync(page, close)
  saveRun(folder, checkFile(page, 'page.html', '2026-01-01T09:00:00+00:00'))
  // "Pricing" opening "Simple pricing" is a warning; opening "Plans" is an error. Same link, same section.
  writeFileSync(page, close.replace('<h2>Simple pricing</h2>', '<h2>Plans</h2>'))
  const second = checkFile(page, 'page.html', '2026-01-02T09:00:00+00:00')
  second.since = compare(previousRun(folder, second), second)
  assert.deepEqual(second.since.changed, ['F1'])
  assert.deepEqual(
    [second.since.fixed.length, second.since.added.length, second.since.still],
    [0, 0, 0],
  )
  const html = renderReport(second)
  assert.match(html, /0 fixed · 0 new · 1 now an error · 0 still open/)
  assert.match(html, /Now an error<\/span>/)
})

test('a menu order problem stays the same problem when an added entry moves the blame', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-history-'))
  const page = join(folder, 'page.html')
  const site = (menu, sections) =>
    `<nav aria-label="Guide">${menu.map((name) => `<a href="#${name}">${name}</a>`).join('')}</nav>` +
    `<main>${sections.map((name) => `<section id="${name}"><h2>${name}</h2></section>`).join('')}</main>`
  // Billing and Profile are swapped. Code blames one of them.
  writeFileSync(
    page,
    site(['Account', 'Billing', 'Profile', 'Team'], ['Account', 'Profile', 'Billing', 'Team']),
  )
  const first = checkFile(page, 'page.html', '2026-01-01T09:00:00+00:00')
  saveRun(folder, first)
  // An entry added after Profile changes which of the two code blames; the swap is unchanged.
  writeFileSync(
    page,
    site(
      ['Account', 'Billing', 'Profile', 'Plans', 'Team'],
      ['Account', 'Profile', 'Plans', 'Billing', 'Team'],
    ),
  )
  const second = checkFile(page, 'page.html', '2026-01-02T09:00:00+00:00')
  const blamed = (report) => report.findings.map((finding) => finding.defect.match(/"([^"]+)"/)[1])
  assert.notDeepEqual(blamed(first), blamed(second), 'the blamed entry moved')
  const since = compare(previousRun(folder, second), second)
  assert.deepEqual([since.fixed.length, since.added.length, since.still], [0, 0, 1])
})

const WHEN = '2026-01-01T09:00:00+00:00'

test('only the latest runs of each page are kept, so the folder does not grow for good', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-keep-'))
  const page = 'test/pages/clean.html'
  const other = checkFile('test/pages/close-label.html', 'test/pages/close-label.html', WHEN)
  saveRun(folder, other)
  for (let minute = 0; minute < KEEP + 5; minute++) {
    const at = `2026-01-01T10:${String(minute).padStart(2, '0')}:00+00:00`
    saveRun(folder, checkFile(page, page, at))
  }
  const names = readdirSync(join(folder, 'runs'))
  assert.equal(names.length, KEEP + 1, "this page's latest runs, and the other page's one run")
  const latest = checkFile(page, page, '2026-01-01T11:30:00+00:00')
  assert.equal(previousRun(folder, latest).timestamp, `2026-01-01T10:${KEEP + 4}:00+00:00`)
})

test('a damaged saved run is skipped, never read as a run and never the end of one', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-damaged-'))
  const page = 'test/pages/clean.html'
  const first = checkFile(page, page, WHEN)
  saveRun(folder, first)
  const [name] = readdirSync(join(folder, 'runs'))
  const path = join(folder, 'runs', name)
  writeFileSync(path, JSON.stringify({ ...first, pages: 'x', since: { previous: 3 } }))
  const later = checkFile(page, page, '2026-01-02T09:00:00+00:00')
  assert.equal(previousRun(folder, later), undefined)
})
