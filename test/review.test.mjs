// Tests the AI review switch end to end with a stand-in agent (test/agents/stand-in.mjs), so no model is used: review, verify and map, an answer that fails the contract, no agent set, and an answer pasted back.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { conform } from '../dist/report/conform.js'
import { findReport } from '../dist/report/read.js'
import { buildPrompt } from '../dist/review/prompt.js'

const FAILING = 'cases/004-label-parity/input.html'
const CLEAN = 'test/pages/clean.html'
const agent = (kind) => `node test/agents/stand-in.mjs ${kind}`
const folder = () => mkdtempSync(join(tmpdir(), 'flowie-review-'))

/** Runs the command with no agent named in the environment, so each test names its own. */
function run(out, ...args) {
  return runIn({}, out, ...args)
}

/** The same, with settings added to the environment, such as the AI_AGENT an AI agent sets. */
function runIn(extra, out, ...args) {
  const env = { ...process.env, ...extra }
  if (!('FLOWIE_AGENT' in extra)) delete env.FLOWIE_AGENT
  const done = spawnSync('node', ['dist/cli.js', ...args, '--out', out], { encoding: 'utf8', env })
  const report = existsSync(join(out, 'report.json'))
    ? JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
    : undefined
  return { status: done.status, text: done.stdout + done.stderr, report }
}

test('a review joins the code checks in one report, and the report follows the contract', () => {
  const out = folder()
  const { status, text, report } = run(out, FAILING, '--review', '--agent', agent('good'))
  assert.equal(status, 1, 'code found problems, so the run fails as it would without the review')
  assert.equal(report.engine, 'both')
  assert.deepEqual(
    report.findings.map((finding) => `${finding.id} ${finding.by} ${finding.severity}`),
    ['R1 model high', 'F1 code medium', 'F2 code medium', 'R2 model medium', 'R3 model low'],
  )
  assert.equal(report.invariant_failures, 5)
  assert.deepEqual(report.counts, { critical: 0, high: 1, medium: 3, low: 1 })
  assert.equal(report.target, FAILING, 'FLOWIE names the target, not the agent')
  assert.match(report.coverage, /Script: true\. Contract: true\. Target: true\./)
  assert.deepEqual(conform(report).problems, [])
  assert.match(text, /AI review · 1 problem · never decides pass or fail/)
  assert.match(text, /◦ 2 opinions and candidates, in the report/)
  assert.match(text, /By node test\/agents\/stand-in\.mjs good in \d+s · answer checked by code/)
  assert.match(
    text,
    /✗ Failed: code found 2 errors · 3 AI findings to review\n {2}Report: (open|start|xdg-open) /,
  )
  assert.match(readFileSync(join(out, 'report.html'), 'utf8'), /Answer checked by code/)
  assert.ok(existsSync(join(out, 'review-prompt.md')) && existsSync(join(out, 'review-answer.md')))

  const checked = spawnSync('node', ['dist/cli.js', 'validate', join(out, 'report.json')])
  assert.equal(checked.status, 0, String(checked.stdout))
})

test("the agent's progress is saved, never shown, unless it fails", () => {
  const out = folder()
  const good = run(out, FAILING, '--review', '--agent', agent('good'))
  assert.doesNotMatch(good.text, /STAND-IN NOISE|flowie-script [0-9a-f]{64} start/)
  assert.match(good.text, /Waiting for your agent… done in \d+s\./)
  assert.match(
    good.text,
    /Asking your agent: node test\/agents\/stand-in\.mjs good · about \d+k tokens/,
  )
  assert.match(readFileSync(join(out, 'review-agent-log.txt'), 'utf8'), /STAND-IN NOISE/)

  const stopped = folder()
  const failed = run(stopped, FAILING, '--review', '--agent', agent('fails'))
  assert.match(failed.text, /The last lines it printed:[\s\S]*Error: not signed in/)
  assert.match(readFileSync(join(stopped, 'review-answer.md'), 'utf8'), /Half an answer/)
  assert.match(failed.text, /Everything it printed: .*review-agent-log\.txt/)
})

test('an agent that repeats the prompt is read from its own answer, not the example', () => {
  const { report } = run(folder(), FAILING, '--review', '--agent', agent('echo'))
  assert.equal(report.engine, 'both')
  assert.doesNotMatch(JSON.stringify(report), /Net Flow/)
})

test('what an agent finds never changes pass or fail', () => {
  const { status, report } = run(folder(), CLEAN, '--review', '--agent', agent('good'))
  assert.equal(report.findings.filter((finding) => finding.by === 'model').length, 3)
  assert.equal(status, 0)
})

for (const [kind, says] of [
  ['made-up-rule', /did not pass the contract check \(1 problem\)[\s\S]*looks-odd/],
  ['no-report', /did not pass the contract check[\s\S]*no FLOWIE report in the answer/],
  [
    'sentences',
    /did not pass the contract check[\s\S]*2 of 2 findings are not in the finding shape/,
  ],
  [
    'killed',
    // Killed by a signal on Mac and Linux. Windows has no signals: a killed process ends with exit 1.
    /The AI review did not run\. Your agent command (was stopped \(SIGKILL\)|stopped with an error \(exit (137|1)\))\./,
  ],
  ['silent', /The AI review did not run\. Your agent command printed nothing\./],
  ['fails', /The AI review did not run\. Your agent command stopped with an error \(exit 3\)\./],
]) {
  test(`an agent that answers badly (${kind}) is turned away, and the code checks stand`, () => {
    const { status, text, report } = run(folder(), FAILING, '--review', '--agent', agent(kind))
    assert.equal(status, 1)
    assert.equal(report.engine, 'code')
    assert.equal(report.findings.length, 2)
    assert.match(text, says)
    assert.match(text, /The code checks above are not affected\./)
  })
}

test('with no agent named, the prompt is saved to paste, and the answer can be handed back', () => {
  const out = folder()
  const first = run(out, FAILING, '--review')
  assert.equal(first.status, 1)
  assert.equal(first.report.engine, 'code')
  // The note on naming an AI comes first, before the code checks, and names no AI tool.
  const note = first.text.indexOf('AI review: FLOWIE needs an AI to ask')
  assert.ok(note >= 0 && note < first.text.indexOf('FLOWIE ·'), first.text)
  assert.match(first.text, /--review --out \S+ --agent '<command>'/)
  assert.match(first.text, /export FLOWIE_AGENT='<command>' {2}to ~\/\.zshrc \(or ~\/\.bashrc\)/)
  assert.match(first.text, /review-prompt\.md/)
  assert.match(first.text, /--review --out \S+ --answer <file>/)
  assert.match(first.text, /The code checks run either way\./)
  assert.doesNotMatch(first.text, /claude|codex|cursor|gemini/i)
  // At the end, only a short reminder.
  assert.match(first.text, /AI review: not run, no AI was named \(see the note at the top\)\./)
  assert.doesNotMatch(first.text, /The code checks above are not affected/)

  const prompt = readFileSync(join(out, 'review-prompt.md'), 'utf8')
  const answer = join(out, 'pasted.md')
  writeFileSync(answer, spawnSync('node', ['test/agents/stand-in.mjs'], { input: prompt }).stdout)
  const second = run(out, FAILING, '--review', '--answer', answer)
  assert.equal(second.report.engine, 'both')
  assert.match(second.text, /Since last run: 0 fixed · 0 new · 2 still open/)
})

test('run by an AI agent with no AI named, FLOWIE tells the agent to answer the prompt itself', () => {
  const { status, text, report } = runIn(
    { AI_AGENT: 'some-agent_1.0' },
    folder(),
    FAILING,
    '--review',
  )
  assert.equal(status, 1, 'the code checks decide, as without the review')
  assert.equal(report.engine, 'code')
  assert.match(text, /AI review: you're running FLOWIE inside an AI agent/)
  assert.match(text, /1\. Read +\S*review-prompt\.md/)
  assert.match(text, /3\. Run +npx flowie-check \S+ --review --out \S+ --answer <file>/)
  assert.doesNotMatch(text, /FLOWIE needs an AI to ask/)
})

test('an agent is told apart only by the neutral AI_AGENT standard (or its older name, AGENT)', async () => {
  const { insideAgent } = await import('../dist/review/inside-agent.js')
  assert.equal(insideAgent({}), false)
  assert.equal(insideAgent({ AI_AGENT: 'claude-code_2.1_agent' }), true)
  assert.equal(insideAgent({ AGENT: 'goose' }), true)
  assert.equal(insideAgent({ AI_AGENT: '  ' }), false, 'set but empty is not set')
  assert.equal(insideAgent({ CODEX_CI: '1', CLAUDECODE: '1' }), false, 'no tool-only markers')
})

test('an off value means no agent, and AI_AGENT is read before AGENT', async () => {
  const { insideAgent } = await import('../dist/review/inside-agent.js')
  for (const off of ['0', 'false', 'no', 'off', 'FALSE', ' off '])
    assert.equal(insideAgent({ AI_AGENT: off }), false, `AI_AGENT=${off}`)
  assert.equal(insideAgent({ AGENT: '0' }), false, 'the older name is read the same way')
  assert.equal(insideAgent({ AGENT: '1' }), true, 'an unnamed agent')
  assert.equal(insideAgent({ AI_AGENT: 'false', AGENT: 'goose' }), false, 'AI_AGENT decides')
  assert.equal(insideAgent({ AI_AGENT: '', AGENT: 'goose' }), true, 'empty falls back to AGENT')
})

test('an agent that takes a file is handed the path of the prompt', () => {
  const command = `${agent('good')} < {prompt}`
  const { report } = run(folder(), FAILING, '--review', '--agent', command)
  assert.match(report.coverage, /Script: true/)
})

test('a target only an agent can read is reviewed by the agent alone', () => {
  const out = folder()
  const described = join(out, 'flow.md')
  writeFileSync(described, 'A settings page with three tabs: Billing, Security, Team.')
  assert.equal(run(out, described).status, 2, 'without --review there is nothing code can check')
  assert.equal(run(out, described, '--review').status, 2, 'no agent, so nothing was checked')

  const { status, text, report } = run(out, described, '--review', '--agent', agent('good'))
  assert.equal(status, 0)
  assert.equal(report.engine, 'model')
  assert.equal(report.target_type, 'prose')
  assert.equal(report.checks, undefined)
  assert.deepEqual(conform(report).problems, [])
  assert.match(text, /◦ AI review only: it never decides pass or fail/)
})

test('an agent that claims code found its findings still never decides pass or fail', () => {
  const out = folder()
  const described = join(out, 'flow.md')
  writeFileSync(described, 'A settings page with three tabs: Billing, Security, Team.')
  const alone = run(out, described, '--review', '--agent', agent('claims-code'))
  assert.equal(alone.status, 0)
  assert.ok(alone.report.findings.every((finding) => !finding.by && !finding.key))
  assert.match(alone.text, /AI review only: it never decides pass or fail/)

  const joined = run(folder(), CLEAN, '--review', '--agent', agent('claims-code'))
  assert.equal(joined.status, 0)
  assert.ok(joined.report.findings.every((finding) => finding.by === 'model' && !finding.key))

  // A saved report no code ran in may not say code found something.
  const claimed = { ...alone.report, findings: [{ ...alone.report.findings[0], by: 'code' }] }
  claimed.invariant_failures = 1
  claimed.counts = { critical: 0, high: 0, medium: 0, low: 0, [claimed.findings[0].severity]: 1 }
  assert.ok(
    conform(claimed).problems.some((problem) =>
      /'by' is code, but no code checks ran/.test(problem),
    ),
  )
})

test('verify asks only about the findings of the last review', () => {
  const out = folder()
  const early = run(out, 'verify', FAILING, '--agent', agent('verify'))
  assert.equal(early.status, 2)
  assert.match(
    early.text,
    /No earlier AI review of .* is saved here, so there is nothing to verify/,
  )
  run(out, FAILING, '--review', '--agent', agent('good'))

  const { status, text, report } = run(out, 'verify', FAILING, '--agent', agent('verify'))
  assert.equal(status, 1)
  assert.match(text, /Verify: 2 of 3 fixed · 1 still there/)
  assert.deepEqual(
    report.findings.filter((finding) => finding.by === 'model').map((finding) => finding.id),
    ['R1'],
  )
  const prompt = readFileSync(join(out, 'verify-prompt.md'), 'utf8')
  assert.match(prompt, /- R1 \[reversible-nav\] The "Invite" panel has no Close\./)
  assert.match(prompt, /Do not look for new problems/)

  // An answer about a finding nobody asked about is turned away.
  const stray = run(out, 'verify', FAILING, '--agent', agent('good'))
  assert.match(stray.text, /not one of the earlier findings/)
})

test('map saves the shape of a system, and turns away an answer without the headings', () => {
  const out = folder()
  const good = run(out, 'map', CLEAN, '--agent', agent('map'))
  assert.equal(good.status, 0)
  assert.match(readFileSync(join(out, 'map.md'), 'utf8'), /## Dead ends/)
  const half = run(folder(), 'map', CLEAN, '--agent', agent('half-map'))
  assert.equal(half.status, 2)
  assert.match(half.text, /missing headings a map must have: Routes, Ways in/)
})

test('the prompt is the same every time, names no vendor, and says what code found', () => {
  const ask = {
    mode: 'review',
    target: 'settings.html',
    typed: ['settings.html'],
    targetType: 'files',
    lens: 'all',
    date: '2026-01-01T09:00:00+00:00',
    content: [{ name: 'settings.html', text: '<nav><a href="#a">A</a></nav>' }],
    code: {
      engine: 'code',
      checks: [{ rule: 'label-parity', status: 'failed' }],
      findings: [
        {
          id: 'F1',
          invariant: 'label-parity',
          kind: 'deterministic',
          defect: 'Tab "A" opens "B".',
          location: 'line 1',
        },
      ],
    },
  }
  const prompt = buildPrompt(ask)
  assert.equal(prompt.text, buildPrompt(ask).text)
  assert.ok(prompt.embedded)
  assert.match(prompt.text, /- \[label-parity\] Tab "A" opens "B"\. \(line 1\)/)
  assert.match(prompt.text, /Rules only you can check: count-parity, /)
  // FLOWIE's own words, up to where the script begins. The script is a released file and is sent as it is.
  const own = prompt.text.slice(0, prompt.text.indexOf('## The script'))
  assert.doesNotMatch(own, /claude|anthropic|openai|codex|chatgpt|gpt|gemini|copilot|cursor/i)

  // Too long to send whole: cut, and said to the agent. Never "open it yourself", which a no-tools agent cannot.
  const long = `<main>${'<p>words</p><script>x()</script>'.repeat(10_000)}<p>last</p></main>`
  const big = buildPrompt({ ...ask, content: [{ name: 'big.html', text: long }] })
  assert.ok(big.embedded && big.cut)
  assert.ok(big.text.length < 160_000 + prompt.text.length, 'cut near the limit')
  assert.doesNotMatch(big.text, /Open it yourself/)
  assert.doesNotMatch(big.text, /<script>x\(\)/, 'scripts go first, before anything is cut')
  assert.match(big.text, /too long to send whole, so each part is cut short/)
  const small = buildPrompt({ ...ask, content: [{ name: 's.html', text: '<p>short</p>' }] })
  assert.equal(small.cut, false)
})

test('the review flags belong to a review', () => {
  assert.equal(run(folder(), CLEAN, '--agent', agent('good')).status, 2)
  assert.equal(run(folder(), CLEAN, '--review', '--lens', 'x-ray').status, 2)
})

test('the terminal is plain in a log, coloured on request, and NO_COLOR wins', () => {
  const plain = run(folder(), FAILING)
  // The terminal's colour codes start with the escape character.
  const ESC = '\u001b['
  assert.ok(!plain.text.includes(ESC))
  const env = (extra) => {
    const done = spawnSync('node', ['dist/cli.js', FAILING, '--out', folder()], {
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '', FORCE_COLOR: '', ...extra },
    })
    return done.stdout
  }
  assert.ok(env({ FORCE_COLOR: '1' }).includes(`${ESC}1;31m✗`))
  // Places are what a person needs to find the problem, so they are never faint.
  assert.match(env({ FORCE_COLOR: '1' }), / {2}"Billing" tab · line 13\n/)
  assert.ok(!env({ FORCE_COLOR: '1', NO_COLOR: '1' }).includes(ESC))
})

test('each problem is one short line with its place, and the verdict is last', () => {
  const { text } = run(folder(), FAILING)
  assert.match(text, /Tab "Billing" opens "Payments" {2,}"Billing" tab · line 13\n/)
  assert.match(text, /Rules: 1 failed · 4 passed · 2 nothing to check · 3 not checked/)
  const lines = text.trim().split('\n')
  assert.match(lines.at(-2), /✗ Failed: code found 2 errors/)
})

test('a stray brace or an odd quote before the report does not hide it', () => {
  const report = JSON.stringify({ tool: 'FLOWIE', findings: [] })
  assert.ok(findReport(report, true))
  assert.ok(findReport(`if (x) { never closed\n${report}`, true))
  assert.ok(findReport(`{ a = '"' }\n${report}`, true))
  assert.equal(findReport('{ never closed, and no report', true), undefined)
})

test('a prompt file in a folder with a space, a dollar sign and a quote still reaches the agent', () => {
  const out = join(folder(), "odd $HOME it's here")
  const { report } = run(out, FAILING, '--review', '--agent', `${agent('good')} < {prompt}`)
  assert.equal(report.engine, 'both')
  assert.match(report.coverage, /Script: true/)
})

test('while the agent works, the counter goes up and the line under it changes every 10 seconds', async () => {
  const { waitingFrame } = await import('../dist/terminal.js')
  assert.deepEqual(waitingFrame(0), [
    '  Waiting for your agent… 0s',
    '  Reading your page the way a new visitor would.',
  ])
  assert.equal(waitingFrame(9)[1], waitingFrame(0)[1], 'the same line for the first 10 seconds')
  assert.equal(waitingFrame(10)[1], '  Looking for dead ends.')
  assert.equal(waitingFrame(65)[0], '  Waiting for your agent… 65s')
  assert.equal(waitingFrame(40)[1], waitingFrame(0)[1], 'the lines come round again')
})

test('after an agent stops, one blank line comes before the results, not two', () => {
  const { text } = run(folder(), FAILING, '--review', '--agent', agent('silent'))
  assert.match(text, /Waiting for your agent… stopped\.\n\n {2}FLOWIE · /)
})

test('an answer with a number where words belong is turned away, and the code result stands', () => {
  const out = folder()
  const first = run(out, CLEAN, '--review')
  assert.equal(first.status, 0)
  const prompt = readFileSync(join(out, 'review-prompt.md'), 'utf8')
  const said = spawnSync('node', ['test/agents/stand-in.mjs'], { input: prompt, encoding: 'utf8' })
  const answer = findReport(said.stdout)
  answer.findings[0].defect = 5
  answer.verified_clean = [7]
  const file = join(out, 'bad.json')
  writeFileSync(file, JSON.stringify(answer))
  const second = run(out, CLEAN, '--review', '--answer', file)
  assert.equal(second.status, 0, 'code found nothing, so the run passes whatever the agent wrote')
  assert.match(second.text, /'defect' is not text/)
  assert.match(second.text, /'verified_clean' holds a line that is not text/)
})

test('when a page is too long to send whole, the person is told, as the agent is', () => {
  const out = folder()
  const page = join(out, 'long.html')
  writeFileSync(page, `<main>${'<p>A sentence of words.</p>'.repeat(8_000)}</main>`)
  const { text } = run(out, page, '--review')
  assert.match(
    text,
    /too long to send to the AI whole, so it saw only the first 150,000 characters/,
  )
  assert.match(readFileSync(join(out, 'review-prompt.md'), 'utf8'), /each part is cut short/)
})

test('verify asks about the latest review, never one dated in the future', async () => {
  const { previousReview } = await import('../dist/history.js')
  const out = folder()
  run(out, FAILING, '--review', '--agent', agent('good'))
  const [name] = readdirSync(join(out, 'runs'))
  const real = JSON.parse(readFileSync(join(out, 'runs', name), 'utf8'))
  const future = { ...real, timestamp: '2099-01-01T09:00:00+00:00' }
  writeFileSync(join(out, 'runs', name.replace('.json', '-2.json')), JSON.stringify(future))
  assert.equal(previousReview(out, real.target, real.pages).timestamp, real.timestamp)
})

test('a design file address is kept as it was typed, never read as a path', () => {
  const out = folder()
  const address = 'https://www.figma.com/design/abc/Flow'
  run(out, address, '--review')
  const prompt = readFileSync(join(out, 'review-prompt.md'), 'utf8')
  assert.match(prompt, /"target": "https:\/\/www\.figma\.com\/design\/abc\/Flow"/)
  assert.doesNotMatch(prompt, /https:\/www\./)
})

test('a suggested command works when copied: every page named, and --out and --lens kept', () => {
  const out = join(folder(), 'my reports')
  const two = run(out, CLEAN, FAILING)
  const wanted = `npx flowie-check ${CLEAN} ${FAILING} --review --out '${out}'`
  assert.ok(two.text.includes(wanted), two.text)
  const page = readFileSync(join(out, 'report.html'), 'utf8')
  assert.ok(
    page.includes(wanted.replaceAll("'", '&#39;')),
    'the report page gives the same command',
  )
  assert.doesNotMatch(page, /\.html, test/)

  const review = run(out, CLEAN, '--review', '--lens', 'a11y')
  assert.match(review.text, /--review --out '[^']+' --lens a11y --answer <file>/)
})

test('the last line names the AI findings left to review, without changing pass or fail', () => {
  const clean = run(folder(), CLEAN, '--review', '--agent', agent('good'))
  assert.equal(clean.status, 0)
  assert.match(clean.text, /✓ Code passed · 3 AI findings to review \(they don't block the merge\)/)
  const failing = run(folder(), FAILING, '--review', '--agent', agent('good'))
  assert.equal(failing.status, 1)
  assert.match(failing.text, /✗ Failed: code found 2 errors · 3 AI findings to review\n/)
  // No AI findings: the line is as it always was.
  const none = run(folder(), CLEAN)
  assert.match(none.text, /✓ Passed: code found no problems\n/)
})
