// Runs the code checks on every test page and compares the report with a saved one, so a change that alters any finding is caught.
// Run with `npm test` (after a build). To accept a deliberate change: UPDATE=1 npm test, then read the diff before committing.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkFile, checkFiles, codeChecks } from '../dist/checks/run.js'
import { renderReport } from '../dist/report/render.js'
import { RULES } from '../dist/report/rules.js'

const PAGES = {
  'case-004-label-parity': 'cases/004-label-parity/input.html',
  'case-005-count-parity': 'cases/005-count-parity/input.html',
  'case-008-enumeration-order': 'cases/008-enumeration-order/input.html',
  'case-010-rendered-value': 'cases/010-rendered-value/input.html',
  'case-011-raw-translation-key': 'cases/011-raw-translation-key/input.html',
  'case-012-placeholder-leaks': 'cases/012-placeholder-leaks/input.html',
  'menu-order': 'examples/pages/menu-order.html',
  'empty-links': 'examples/pages/empty-links.html',
  'rendered-as-file': 'examples/pages/rendered.html',
  clean: 'test/pages/clean.html',
  'close-label': 'test/pages/close-label.html',
  'left-out-section': 'test/pages/left-out-section.html',
  'section-labels': 'test/pages/section-labels.html',
  'plain-list': 'test/pages/plain-list.html',
  'edge-cases': 'test/pages/edge-cases.html',
  'sign-in': 'test/pages/sign-in.html',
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
    // The report never prints its own missing values. A page that shows those words on purpose (case 010) quotes them.
    if (!/undefined|\[object Object\]/.test(readFileSync(page, 'utf8')))
      assert.doesNotMatch(html, /undefined|\[object Object\]/)
  })
}

test('case 011: three raw translation keys are caught, and look-alikes are left alone', () => {
  const page = PAGES['case-011-raw-translation-key']
  const report = checkFile(page, page, WHEN)
  assert.deepEqual(
    report.findings.map((finding) => [finding.invariant, finding.defect]),
    [
      ['rendered-value', 'A raw translation key reached the screen: invite.toast.success.'],
      [
        'rendered-value',
        'A raw translation key reached the screen: settings.members.invite_button.',
      ],
      ['rendered-value', 'A raw translation key reached the screen: members.empty.title.'],
    ],
  )
})

test('case 012: ten placeholders are caught, and look-alikes are left alone', () => {
  const page = PAGES['case-012-placeholder-leaks']
  const report = checkFile(page, page, WHEN)
  assert.deepEqual(
    report.findings.map((finding) => [finding.invariant, finding.defect]),
    [
      ['rendered-value', 'An unfilled template tag reached the screen: ${user.name}.'],
      ['rendered-value', 'An unfilled template tag reached the screen: %s.'],
      ['rendered-value', 'An unfilled template tag reached the screen: {0}.'],
      ['rendered-value', 'An unfilled template tag reached the screen: {name}.'],
      ['rendered-value', 'An unfilled template tag reached the screen: %d.'],
      ['rendered-value', 'An unfilled template tag reached the screen: %@.'],
      ['rendered-value', 'Placeholder text reached the screen: Lorem ipsum.'],
      ['rendered-value', 'Placeholder text reached the screen: TODO.'],
      ['rendered-value', 'Placeholder text reached the screen: FIXME.'],
      ['rendered-value', 'Placeholder text reached the screen: TBD.'],
    ],
  )
})

// Each rule's list of what code catches is true: code flags every item, alone on a page.
for (const rule of RULES.filter((rule) => rule.catches)) {
  test(`${rule.name}: code catches everything its list says it does`, () => {
    const folder = mkdtempSync(join(tmpdir(), 'flowie-catches-'))
    for (const text of rule.catches) {
      const page = join(folder, 'page.html')
      writeFileSync(page, `<!doctype html><title>Page</title><main><p>${text}</p></main>`)
      const caught = checkFile(page, page, WHEN).findings.some(
        (finding) => finding.invariant === rule.name,
      )
      assert.ok(
        caught,
        `src/report/rules.ts says ${rule.name} catches "${text}", but code does not`,
      )
    }
  })
}

// A rule is not done until it catches the miss it was made for. Every case says what motivated it. When the miss is text that reached a screen, it is quoted in backticks: a case must hold it, and a code rule must catch it there.
for (const folder of readdirSync('cases').filter((name) => /^\d{3}-/.test(name))) {
  test(`case ${folder}: holds its motivating miss, and code catches it`, () => {
    const expected = readFileSync(`cases/${folder}/expected.md`, 'utf8')
    const line = /^Motivated by: (.+)$/m.exec(expected)
    assert.ok(line, `cases/${folder}/expected.md needs a "Motivated by:" line (or "none recorded")`)
    const miss = /`([^`]+)`/.exec(line[1])?.[1]
    if (!miss) return
    const held = /\(held by case (\d{3})\)/.exec(line[1])?.[1]
    const holder = held ? readdirSync('cases').find((name) => name.startsWith(`${held}-`)) : folder
    assert.ok(holder, `case ${held} does not exist`)
    const input = readdirSync(`cases/${holder}`).find((name) => /^input\.(html|md)$/.test(name))
    assert.ok(input, `cases/${holder} has no text input to hold "${miss}"`)
    const page = `cases/${holder}/${input}`
    assert.ok(readFileSync(page, 'utf8').includes(miss), `${page} does not hold "${miss}"`)
    const rules = /^Defends: (.+)$/m
      .exec(expected)[1]
      .split(',')
      .map((name) => name.trim())
    if (!input.endsWith('.html') || !rules.some(codeChecks)) return
    const caught = checkFile(page, page, WHEN).findings.some(
      (finding) => rules.includes(finding.invariant) && finding.defect.includes(miss),
    )
    assert.ok(
      caught,
      `code does not catch "${miss}" in ${page}, the miss ${rules.join(', ')} was made for`,
    )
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
  assert.match(plain.stdout, /Rules: 1 with warnings · 4 passed/)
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

test('a sign-in page passes, but says only the sign-in page was read', () => {
  const page = 'test/pages/sign-in.html'
  const report = checkFile(page, page, WHEN)
  assert.deepEqual(report.sign_in, ['sign-in.html'])
  assert.match(report.coverage, /This is a sign-in page, so FLOWIE read the sign-in page only/)
  const html = renderReport(report)
  assert.match(html, /Passed, but only a sign-in page was read/)
  assert.match(html, /folder with their code \(src, app, pages…\), using an AI that can read files/)
  assert.match(html, /npx flowie-check &lt;folder&gt; --review/)
  assert.doesNotMatch(html, /npx flowie-check test\/pages\/sign-in\.html --review/)

  const out = mkdtempSync(join(tmpdir(), 'flowie-sign-in-'))
  const run = spawnSync('node', ['dist/cli.js', page, '--out', out], { encoding: 'utf8' })
  assert.equal(run.status, 0, 'a sign-in page may be what the person meant to check')
  assert.match(run.stdout, /! This is a sign-in page\. FLOWIE read this page only/)
  assert.match(
    run.stdout,
    /folder with their code \(src, app, pages…\), using an AI that can read files/,
  )
  assert.match(run.stdout, /npx flowie-check <folder> --review/)
  assert.match(run.stdout, /! Passed, but only a sign-in page was read/)
  assert.doesNotMatch(
    run.stdout,
    /rules need an AI agent/,
    'no hint to review the sign-in page itself',
  )
})

test('a problem on a sign-in page still fails the run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flowie-sign-in-'))
  const page = join(dir, 'broken.html')
  writeFileSync(page, '<input type="PASSWORD"><a href="#nowhere">Help</a>')
  const run = spawnSync('node', ['dist/cli.js', page, '--out', join(dir, 'out')], {
    encoding: 'utf8',
  })
  assert.equal(run.status, 1)
  assert.match(run.stdout, /This is a sign-in page/)
  assert.match(run.stdout, /✗ Failed: code found 1 error/)
})

test('of several pages, only the sign-in ones are named, and the headline stays a plain pass', () => {
  const pages = ['test/pages/sign-in.html', 'test/pages/clean.html']
  const report = checkFiles(pages, WHEN)
  assert.deepEqual(report.sign_in, ['test/pages/sign-in.html'], 'named as in the pages list')
  assert.ok(report.pages.includes(report.sign_in[0]))
  assert.match(report.coverage, /1 of 2 pages are sign-in pages/)
  assert.doesNotMatch(renderReport(report), /only a sign-in page was read/)
})

test('a page with no sign-in form is never called a sign-in', () => {
  const page = 'test/pages/clean.html'
  assert.equal(checkFile(page, page, WHEN).sign_in, undefined)
})

test('a sign-in with no password field is still a sign-in: an emailed code, or a one-time code', () => {
  const page = 'test/pages/sign-in-code.html'
  assert.deepEqual(checkFile(page, page, WHEN).sign_in, ['sign-in-code.html'])
  const code = pageFrom('<form><input autocomplete="one-time-code"><button>Verify</button></form>')
  assert.deepEqual(checkFile(code.page, code.page, WHEN).sign_in, ['page.html'])
  const login = pageFrom(
    '<h2>Welcome back</h2><form><input name="user" autocomplete="username"><input type="submit" value="Log in"></form>',
  )
  assert.deepEqual(checkFile(login.page, login.page, WHEN).sign_in, ['page.html'])
})

test('an email box that is not a sign-in is never called one', () => {
  // A newsletter form, on a page whose header links to the sign-in elsewhere.
  const { page } = pageFrom(
    `<header><a href="/login">Sign in</a></header><h1>Pantry</h1>
     <form><input type="email" autocomplete="email"><button>Subscribe</button></form>`,
  )
  assert.equal(checkFile(page, page, WHEN).sign_in, undefined)
  // The sign-in words are in another form than the email box.
  const other = pageFrom(
    `<form><input type="email"><button>Subscribe</button></form>
     <form action="/login"><button>Sign in with Google</button></form>`,
  )
  assert.equal(checkFile(other.page, other.page, WHEN).sign_in, undefined)
})

test('rendered-value: a value that never arrived is caught, and a page about code is left alone', () => {
  const page = 'cases/010-rendered-value/input.html'
  const report = checkFile(page, page, WHEN)
  const found = report.findings.filter((finding) => finding.invariant === 'rendered-value')
  assert.deepEqual(
    found.map((finding) => finding.defect),
    [
      'An unfilled template tag reached the screen: {{user.firstName}}.',
      '"undefined" is shown where a value belongs.',
      '"Invalid Date" is shown where a date belongs.',
      '"NaN" is shown where a number belongs: "NaN GB".',
      '"[object Object]" is shown where a value belongs.',
    ],
  )
  // Every finding is an error, placed by its element and line.
  assert.ok(found.every((finding) => finding.severity === 'medium'))
  assert.match(found[0].location, /line 15/)
  // The Help section shows the same words on purpose, inside <code> and <pre>.
  assert.ok(!found.some((finding) => /JavaScript|a template tag, shown/.test(finding.defect)))
  assert.equal(report.checks.find((check) => check.rule === 'rendered-value').status, 'failed')
})

test('rendered-value: a clean page passes, and "null" in a sentence is a word, not a leak', () => {
  const { page } = pageFrom(
    '<h2>Terms</h2><p>A null result is still a result.</p><span>null</span><p>Count: <b>0</b></p>',
  )
  const report = checkFile(page, page, WHEN)
  const found = report.findings.filter((finding) => finding.invariant === 'rendered-value')
  assert.deepEqual(
    found.map((finding) => finding.defect),
    ['"null" is shown where a value belongs.'],
  )
  const clean = pageFrom('<h2>Plans</h2><p>Storage used: <b>2 GB</b> of 10 GB.</p>')
  const passed = checkFile(clean.page, clean.page, WHEN)
  assert.equal(passed.checks.find((check) => check.rule === 'rendered-value').status, 'passed')
})

test('every rule reads an in-page link the same way: "#top", <a name> markers and encoded names', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flowie-links-'))
  const page = join(dir, 'page.html')
  writeFileSync(
    page,
    `<nav><a href="#top">Top</a><a href="#help">Help</a><a href="#caf%C3%A9">Café</a></nav>
     <a name="help"></a><h2>Help</h2>
     <section id="café"><h2>Café</h2></section>
     <p><a href="#caf%C3%A9">the café</a> and <a href="#email">your email</a></p>
     <form><input name="email"></form>`,
  )
  const findings = checkFile(page, page, WHEN).findings.map((f) => `${f.invariant}: ${f.defect}`)
  // The menu's "Top" and marker links go somewhere, and the encoded link finds its section.
  assert.ok(!findings.some((f) => f.startsWith('count-parity')), findings.join('\n'))
  // A form field's name is not a place a link can go: a browser scrolls only to an id or an <a name>.
  assert.deepEqual(
    findings.filter((f) => f.startsWith('control-has-effect')),
    ['control-has-effect: "your email" link points to "#email", which is not on this page.'],
  )
})

test('a label and a heading made only of symbols are compared by their symbols', async () => {
  const { compareLabel } = await import('../dist/checks/label-parity.js')
  assert.deepEqual(compareLabel('★', '★'), { kind: 'same' })
  assert.deepEqual(compareLabel('★', ' ★ '), { kind: 'same' })
  assert.deepEqual(compareLabel('★', '→'), { kind: 'different' })
  assert.deepEqual(compareLabel('★', 'Favourites'), { kind: 'different' }, 'a symbol is not a word')
})

test('a current-page link with no address is a warning that says what it is', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flowie-current-'))
  const page = join(dir, 'page.html')
  writeFileSync(
    page,
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a aria-current="page">Settings</a></li></ol></nav>
     <nav><a href="/a" aria-current="page">Alpha</a><a aria-current="page">Beta</a></nav>`,
  )
  const found = checkFile(page, page, WHEN).findings.map((f) => `${f.severity} ${f.defect}`)
  assert.deepEqual(found, [
    'low Breadcrumb "Settings" marks the current page, but is a link with no address.',
    'low "Beta" link marks the current page, but is a link with no address.',
  ])
  const run = spawnSync('node', ['dist/cli.js', page, '--out', join(dir, 'out')], {
    encoding: 'utf8',
  })
  assert.equal(run.status, 0, 'a warning does not fail the run')
  const strict = spawnSync('node', ['dist/cli.js', page, '--strict', '--out', join(dir, 'out')], {
    encoding: 'utf8',
  })
  assert.equal(strict.status, 1, '--strict makes it fail')
})

test('the report page allows its own script only, by fingerprint, and loads nothing from outside', async () => {
  const { createHash } = await import('node:crypto')
  const page = 'cases/004-label-parity/input.html'
  const html = renderReport(checkFile(page, page, WHEN))
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1]
  assert.ok(policy, 'the page states its policy')
  assert.match(policy, /default-src 'none'/)
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1]
  const hash = createHash('sha256').update(script).digest('base64')
  assert.ok(policy.includes(`'sha256-${hash}'`), 'the one script allowed is the page’s own')
  assert.doesNotMatch(html, /https:\/\/fonts\.(googleapis|gstatic)\.com/)
})

/** A test page made from HTML, in a folder of its own. */
function pageFrom(html, name = 'page.html') {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-test-'))
  const page = join(folder, name)
  writeFileSync(page, `<!doctype html><html><body>${html}</body></html>`)
  return { folder, page }
}

test('the terminal never cuts a problem at a full stop inside quoted page text', () => {
  const { folder, page } = pageFrom(
    `<section><h2>Inflow vs. Outflow</h2><div><span>Outflow</span><span>Inflow</span></div></section>
<nav><a href="#a">Profile</a><a href="#b">Billing</a></nav>
<section id="a"><h2>1. Profile page</h2></section><section id="b"><h2>Billing</h2></section>`,
  )
  const { stdout } = spawnSync('node', ['dist/cli.js', page, '--out', folder], {
    encoding: 'utf8',
  })
  assert.match(stdout, /"Inflow vs\. Outflow" shows them as Outflow, Inflow/)
  assert.match(stdout, /Link "Profile" opens "1\. Profile page"/)
})

/** The label-parity findings on a page made from HTML, as "severity defect". */
const labelFindings = (html) => {
  const { page } = pageFrom(html)
  return checkFile(page, page, WHEN)
    .findings.filter((finding) => finding.invariant === 'label-parity')
    .map((finding) => `${finding.severity} ${finding.defect}`)
}

test('text inside a hidden element is not part of a label', () => {
  assert.deepEqual(
    labelFindings(`<nav><a href="#a">Profile</a><a href="#b">Billing<span hidden> (new)</span></a></nav>
<section id="a"><h2>Profile</h2></section><section id="b"><h2>Billing</h2></section>`),
    [],
  )
  // A tab panel hidden until its tab is chosen still has its heading.
  assert.deepEqual(
    labelFindings(`<div role="tablist"><a role="tab" aria-controls="p1" href="#p1">Profile</a><a role="tab" aria-controls="p2" href="#p2">Billing</a></div>
<div id="p1" role="tabpanel"><h2>Profile</h2></div><div id="p2" role="tabpanel" hidden><h2>Payments</h2></div>`),
    ['medium Tab "Billing" opens "Payments".'],
  )
})

test("an icon's title is not part of a label, and text drawn in a chart still counts", () => {
  assert.deepEqual(
    labelFindings(`<nav><a href="#a"><svg><title>User icon</title><desc>A person</desc></svg>Profile</a><a href="#b">Billing</a></nav>
<section id="a"><h2>Profile</h2></section><section id="b"><h2>Billing</h2></section>`),
    [],
  )
  // A chart's legend drawn as SVG text is on screen, so the order rule still reads it.
  const { page } = pageFrom(
    `<section><h2>Inflow vs. Outflow</h2><svg><text>Outflow</text><text>Inflow</text></svg></section>`,
  )
  assert.deepEqual(
    checkFile(page, page, WHEN).findings.map((finding) => finding.invariant),
    ['enumeration-order'],
  )
})

test('a number on one side only is not part of a label, but two different numbers still differ', () => {
  assert.deepEqual(
    labelFindings(`<nav><a href="#a">Profile</a><a href="#b">Inbox 3</a><a href="#c">Billing</a></nav>
<section id="a"><h2>1. Profile</h2></section><section id="b"><h2>Inbox</h2></section><section id="c"><h2>Step 2: Billing</h2></section>`),
    ['low Link "Billing" opens "Step 2: Billing", which adds "Step".'],
  )
  assert.deepEqual(
    labelFindings(`<nav><a href="#a">Top 10</a><a href="#b">2024</a></nav>
<section id="a"><h2>Top 5</h2></section><section id="b"><h2>2025</h2></section>`),
    ['medium Link "Top 10" opens "Top 5".', 'medium Link "2024" opens "2025".'],
  )
})

test('an icon marked aria-hidden is not part of a label; an icon a screen reader reads aloud still is', () => {
  assert.deepEqual(
    labelFindings(`<nav><a href="#a"><i class="material-icons" aria-hidden="true">person</i> Profile</a><a href="#b">Billing</a></nav>
<section id="a"><h2><i aria-hidden="true">badge</i> Profile</h2></section><section id="b"><h2>Billing</h2></section>`),
    [],
  )
  assert.deepEqual(
    labelFindings(`<nav><a href="#a"><i class="material-icons">person</i> Profile</a><a href="#b">Billing</a></nav>
<section id="a"><h2>Profile</h2></section><section id="b"><h2>Billing</h2></section>`),
    ['low Link "person Profile" opens "Profile", which drops "person".'],
  )
  // A chart's legend is often hidden from screen readers but is on screen, so the order rule still reads it.
  const { page } = pageFrom(
    `<section><h2>Inflow vs. Outflow</h2><div aria-hidden="true"><span>Outflow</span><span>Inflow</span></div></section>`,
  )
  assert.deepEqual(
    checkFile(page, page, WHEN).findings.map((finding) => finding.invariant),
    ['enumeration-order'],
  )
})
