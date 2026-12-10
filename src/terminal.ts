// What a run prints in the terminal: one section for the code checks and one for the AI review, each problem on a short line with its place, and the verdict last, where people and build logs look.
import { basename } from 'node:path'
import { COPY } from './report/copy.js'
import { RULES, titleFor } from './report/rules.js'
import { oneLine } from './untrusted.js'
import type { Finding, Report } from './report/types.js'
import {
  codeRan,
  foundBy,
  isWarning,
  modelRan,
  nothingChecked,
  nowChanged,
  onlySignIn,
  onlyText,
} from './report/verdict.js'

export interface Summary {
  /** Where the report page was saved, as the person would type it. */
  reportPath: string
  /** The targets as the person typed them, for the command that adds the AI review. */
  typed: string
  /** That command in full, with the flags it keeps (--out, --lens), when the run built it. */
  review?: string
  /** Lines about the AI review that are not in the report: no agent set, the agent failed, its answer was turned away. */
  notes?: string[]
  /** True when the person asked for a review, so the line suggesting one is left out. */
  asked?: boolean
  /** The agent that answered and how long it took. Absent when the answer was pasted back. */
  ran?: { agent: string; seconds: number }
  allowEmpty?: boolean
  /** --strict: warnings fail the run too. */
  strict?: boolean
}

/** Colour only on a terminal, never in a file or a build log. NO_COLOR turns it off; FORCE_COLOR turns it on. */
function colourOn(): boolean {
  if (process.env.NO_COLOR) return false
  if (process.env.FORCE_COLOR !== undefined) return process.env.FORCE_COLOR !== '0'
  return Boolean(process.stdout.isTTY)
}

const paint = (code: string) => (text: string) =>
  colourOn() ? `\u001b[${code}m${text}\u001b[0m` : text
// The terminal's own red, green and yellow, in bold: the person's theme picks the shade, so it suits a
// light or a dark background, and many terminals show bold colours brighter. Colour never carries the
// meaning alone: ✗ and ✓ and the words "Failed" and "Passed" do.
const red = paint('1;31')
const green = paint('1;32')
const yellow = paint('1;33')
// Faint, not grey: a faint version of the terminal's own text colour reads on light and dark themes alike,
// where a fixed grey can sit too close to a dark background.
const faint = paint('2')
const bold = paint('1')

/** Lines are kept to the window's width, between 60 and 120 characters; 100 when the output is not a terminal. */
const width = () => Math.max(60, Math.min(process.stdout.columns || 100, 120))

/** Breaks text into lines no wider than `room`, at spaces. */
function wrap(text: string, room: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > room) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  return line ? [...lines, line] : lines
}

/**
 * The first sentence of a finding, without its full stop. The rest is in the report. A full stop inside
 * quoted page text ("Inflow vs. Outflow", "1. Profile") is part of the quote, not the end of the sentence.
 */
function firstSentence(text: string): string {
  let quoted = false
  for (let at = 0; at < text.length; at++) {
    const char = text[at]!
    if (char === '"') quoted = !quoted
    else if (char === '“') quoted = true
    else if (char === '”') quoted = false
    else if (
      !quoted &&
      '.!?'.includes(char) &&
      (at + 1 === text.length || /\s/.test(text[at + 1]!))
    )
      return text.slice(0, char === '.' ? at : at + 1)
  }
  return text.replace(/\.$/, '')
}

/** Where a finding is, as short as it can be: a one-page run does not repeat the page's name. */
function placeOf(finding: Finding, report: Report): string {
  if (finding.page && !finding.location.includes(finding.page))
    return `${finding.page} · ${finding.location}`
  // Several files from one folder: the folder is in the heading, so each place keeps only the file.
  if ((report.pages ?? []).length > 1) return finding.location.replace(`${report.target}/`, '')
  const name = basename(report.target)
  return finding.location.endsWith(` of ${name}`)
    ? finding.location.slice(0, -` of ${name}`.length)
    : finding.location
}

/** The problems under each rule, in the rules' own order: the rule on one line, then each problem with its place. */
function listed(findings: Finding[], report: Report, byCode: boolean): string[] {
  const room = width() - 6
  // Only code findings are warnings. When a rule has both kinds, each warning says so.
  const warning = (finding: Finding) => byCode && isWarning(finding)
  const mixed = (rule: string) => {
    const mine = findings.filter((finding) => finding.invariant === rule)
    return mine.some(warning) && !mine.every(warning)
  }
  const rows = findings.map((finding) => {
    // A finding's words and place come from the page, so each is printed as part of one line.
    const text = firstSentence(oneLine(finding.defect))
    const said = warning(finding) && mixed(finding.invariant)
    return {
      finding,
      text,
      shown: said ? `${text} ${yellow(COPY.warningMark)}` : text,
      // How wide the row looks, without the colour codes.
      length: text.length + (said ? COPY.warningMark.length + 1 : 0),
      place: oneLine(placeOf(finding, report)),
    }
  })
  // The places line up in one column when every problem and its place fit on a line.
  const column = rows.reduce((most, row) => Math.max(most, row.length), 0)
  const together = rows.every((row) => column + 2 + row.place.length <= room)

  const lines: string[] = []
  for (const rule of RULES) {
    const mine = rows.filter((row) => row.finding.invariant === rule.name)
    if (mine.length === 0) continue
    // A rule whose problems are all warnings gets an amber "!"; any error makes it a red "✗".
    const mark = mine.every((row) => warning(row.finding)) ? yellow('!') : red('✗')
    lines.push(`  ${mark} ${bold(titleFor(rule.name, byCode))}  ${faint(rule.name)}`)
    for (const row of mine) {
      if (together) lines.push(`      ${row.shown}${' '.repeat(column - row.length)}  ${row.place}`)
      else {
        // Wrapped as plain words, so "(warning)" stays at the end of the problem's own line.
        const said = row.shown !== row.text
        const text = wrap(said ? `${row.text} ${COPY.warningMark}` : row.text, room)
        if (said) text.push(text.pop()!.replace(COPY.warningMark, yellow(COPY.warningMark)))
        lines.push(
          ...text.map((line) => `      ${line}`),
          ...wrap(row.place, room).map((line) => `      ${line}`),
        )
      }
    }
  }
  return lines
}

const TALLY = [
  ['failed', 'failed'],
  ['passed', 'passed'],
  ['nothing-to-check', 'nothing to check'],
  ['not-checked', 'not checked'],
] as const

function codeSection(report: Report, findings: Finding[], ai: boolean): string[] {
  const pages = report.pages ?? []
  const empty = nothingChecked(report)
  const warnings = findings.filter(isWarning).length
  const found = findings.length
    ? pages.length > 1
      ? COPY.terminalProblemsOn(
          findings.length,
          new Set(findings.map((finding) => finding.page)).size,
          pages.length,
        )
      : COPY.codeFound(findings.length - warnings, warnings)
    : empty
      ? COPY.nothingToCheck
      : COPY.noProblems
  const lines = [`  ${bold(COPY.sectionCode)} · ${found.toLowerCase()} · ${COPY.codeDecides}`]
  for (const line of listed(findings, report, true)) lines.push(line)

  const checks = report.checks ?? []
  // A rule whose code findings are all warnings is "failed" in the report's own terms; here it is said plainly.
  const onlyWarnings = (rule: string) => {
    const mine = findings.filter((finding) => finding.invariant === rule)
    return mine.length > 0 && mine.every(isWarning)
  }
  const warned = checks.filter((result) => onlyWarnings(result.rule)).length
  const tally = TALLY.map(([status, words]) => {
    const n = checks.filter(
      (result) => result.status === status && !(status === 'failed' && onlyWarnings(result.rule)),
    ).length
    // In a run with both, the rules code did not run were the agent's to check.
    const said = status === 'not-checked' && ai ? COPY.tallyLeftToAi : words
    return n ? `${n} ${said}` : ''
  }).filter(Boolean)
  // Warnings sit right after failures, before what passed.
  const failedFirst = tally[0]?.endsWith(' failed') ? 1 : 0
  if (warned) tally.splice(failedFirst, 0, `${warned} ${COPY.tallyWarnings}`)
  lines.push(`    ${faint(`${COPY.tallyRules} ${tally.join(' · ')}`)}`)
  // A sign-in page is said plainly, so a pass is not taken for a pass on the whole app.
  const signIn = report.sign_in?.length ?? 0
  if (signIn)
    lines.push(
      `  ${yellow('!')} ${COPY.signInNotice(signIn, Math.max(pages.length, 1))}`,
      `    ${COPY.signInHint}`,
      `      ${COPY.signInCommand}`,
    )
  // Words alone are said plainly, so a pass on a page with no structure is not taken for more.
  if (onlyText(report)) lines.push(`  ${yellow('!')} ${COPY.onlyText}`)
  // An empty read says what it read, so the reason is on screen and not only in the report.
  if (empty && report.coverage)
    lines.push(...wrap(oneLine(report.coverage), width() - 4).map((line) => `    ${line}`))
  if (report.since)
    lines.push(
      `    ${COPY.sinceShort(report.since.fixed.length, report.since.added.length, nowChanged(report), report.since.still)}`,
    )
  if (report.since?.checker)
    lines.push(
      ...wrap(
        COPY.sinceChecker(report.since.checker.from, report.since.checker.to),
        width() - 4,
      ).map((line) => `    ${line}`),
    )
  return lines
}

function aiSection(report: Report, summary: Summary): string[] {
  const facts = report.findings.filter(
    (finding) => finding.kind === 'deterministic' && foundBy(report, finding) === 'model',
  )
  const opinions =
    report.findings.length - report.findings.filter((f) => f.kind === 'deterministic').length
  const found = facts.length ? COPY.problems(facts.length) : COPY.noProblems
  const lines = [`  ${bold(COPY.sectionAi)} · ${found.toLowerCase()} · ${COPY.aiNeverDecides}`]
  for (const line of listed(facts, report, false)) lines.push(line)
  if (opinions) lines.push(`  ${faint('◦')} ${COPY.opinionsInReport(opinions)}`)
  lines.push(`    ${faint(oneLine(COPY.aiBy(summary.ran)))}`)
  return lines
}

/** What code decided, and whether the run passes. */
function codeVerdict(report: Report, found: Finding[], summary: Summary): [string, boolean] {
  const warnings = found.filter(isWarning).length
  const errors = found.length - warnings
  if (errors) return [`${red('✗')} ${bold(COPY.verdictFailed(errors, warnings))}`, false]
  if (warnings && summary.strict)
    return [`${red('✗')} ${bold(COPY.verdictStrict(warnings))}`, false]
  // Nothing checked (on any page of several) is not a pass, warnings or not: the words match exit code 2.
  const allowEmpty = Boolean(summary.allowEmpty)
  if (nothingChecked(report) && !allowEmpty) return [`${yellow('–')} ${bold(COPY.notAPass)}`, false]
  if (warnings) return [`${yellow('!')} ${bold(COPY.verdictPassedWarnings(warnings))}`, true]
  if (nothingChecked(report)) return [`${green('✓')} ${COPY.verdictEmptyAllowed}`, true]
  if (onlySignIn(report)) return [`${yellow('!')} ${bold(COPY.verdictSignInOnly)}`, true]
  return [`${green('✓')} ${bold(COPY.verdictPassed)}`, true]
}

/**
 * The last line: did the run pass? Only what code found decides it, and a warning only with --strict.
 * What an AI found is named after it, so a pass is never read as "nothing left to look at".
 */
function verdict(report: Report, found: Finding[], summary: Summary): string {
  if (!codeRan(report)) return `${faint('◦')} ${COPY.verdictAiOnly}`
  const [line, passes] = codeVerdict(report, found, summary)
  const ai = report.findings.filter((finding) => foundBy(report, finding) === 'model').length
  if (!ai) return line
  const plain = !found.length && line.endsWith(bold(COPY.verdictPassed))
  const said = plain ? `${green('✓')} ${bold(COPY.codePassed)}` : line
  return `${said} · ${COPY.aiToReview(ai, passes)}`
}

export interface NoAi {
  mode: string
  /** Where the prompt was saved, as the person would type it. */
  promptPath: string
  /** The command that asks again, without --agent or --answer. */
  again: string
  /** True when code checks run too, so the note can say they are not held up. */
  code: boolean
  /** True when an AI agent started FLOWIE: it is told to answer the prompt itself. */
  inside: boolean
}

/** Printed before anything else when an AI is asked for and none is named, so the way to name one is seen first. */
export function noAiNote(need: NoAi): string {
  const label = COPY.aiLabel(need.mode)
  const answer = `${need.again} --answer <file>`
  const lines = need.inside
    ? [
        `  ${bold(COPY.insideAnAgent(label))}`,
        '',
        `    ${COPY.answerItYourself}`,
        `      1. ${COPY.stepRead.padEnd(5)}  ${need.promptPath}`,
        `      2. ${COPY.stepSave}`,
        `      3. ${COPY.stepRun.padEnd(5)}  ${answer}`,
      ]
    : [
        `  ${bold(COPY.needsAnAi(label))}`,
        '',
        ...COPY.needsAnAiWhy.map((line) => `    ${line}`),
        '',
        `      ${COPY.thisRun.padEnd(14)}  ${need.again} --agent '<command>'`,
        `      ${COPY.everyRun.padEnd(14)}  ${COPY.everyRunHow("export FLOWIE_AGENT='<command>'")}`,
        '',
        `    ${COPY.whichCommand}`,
        `      ${COPY.examplesLink}`,
        '',
        `    ${COPY.noAiAtAll}`,
        `      ${need.promptPath}`,
        `    ${COPY.thenAnswer}`,
        `      ${answer}`,
      ]
  if (need.code) lines.push('', `    ${faint(COPY.codeRunsAnyway)}`)
  return ['', ...lines].join('\n')
}

/** What the waiting screen shows after so many seconds: the counter, and a line that changes every 10 seconds. */
export function waitingFrame(seconds: number): [string, string] {
  const lines = COPY.waitingLines
  return [
    `  ${COPY.waiting} ${seconds}s`,
    `  ${faint(lines[Math.floor(seconds / 10) % lines.length]!)}`,
  ]
}

/**
 * Shows the wait while the agent works. On a terminal, the counter and its line are redrawn in
 * place every second; in a file or a build log, nothing moves: one line, finished by `end`.
 * `end` writes the last word ("done in 12s." or "stopped.") on the waiting line.
 */
export function waitingScreen(): { end: (word: string) => void } {
  if (!process.stdout.isTTY) {
    process.stdout.write(`  ${COPY.waiting}`)
    return { end: (word) => console.log(` ${word}`) }
  }
  const began = Date.now()
  // Up to the first of the two lines, and clear from there down, before each redraw.
  const back = '\u001b[1A\r\u001b[0J'
  process.stdout.write(waitingFrame(0).join('\n'))
  const tick = setInterval(() => {
    const seconds = Math.floor((Date.now() - began) / 1000)
    process.stdout.write(back + waitingFrame(seconds).join('\n'))
  }, 1000)
  return {
    end: (word) => {
      clearInterval(tick)
      process.stdout.write(`${back}  ${COPY.waiting} ${word}\n`)
    },
  }
}

/** The command that opens a file in the person's own system. */
const opener = () =>
  process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open'

export function terminalSummary(report: Report, summary: Summary): string {
  const code = codeRan(report)
  const ai = modelRan(report)
  const codeFindings = report.findings.filter(
    (finding) => finding.kind === 'deterministic' && foundBy(report, finding) === 'code',
  )
  const pages = report.pages ?? []
  const what = oneLine(report.target).replace(/^https?:\/\//, '')
  const lines = [
    '',
    `  ${bold('FLOWIE')} · ${what}${pages.length > 1 ? ` · ${pages.length} pages` : ''}`,
    '',
  ]
  // Line by line: a very long list spread into one call overflows the stack.
  if (code) for (const line of [...codeSection(report, codeFindings, ai), '']) lines.push(line)
  if (ai) for (const line of [...aiSection(report, summary), '']) lines.push(line)
  for (const note of summary.notes ?? []) lines.push(`  ${note}`, '')

  const waiting = (report.checks ?? []).filter((result) => result.status === 'not-checked').length
  // On a sign-in page the hint above already says where an AI review helps: the source, not this page.
  if (waiting && !ai && !summary.asked && !report.sign_in?.length)
    lines.push(
      `  ${COPY.terminalWaiting(waiting)}`,
      `    ${summary.review ?? COPY.reviewCommand(summary.typed)}`,
      '',
    )

  lines.push(
    `  ${verdict(report, codeFindings, summary)}`,
    `  ${faint(`${COPY.reportAt}`)} ${opener()} ${summary.reportPath}`,
    '',
  )
  return lines.join('\n')
}
