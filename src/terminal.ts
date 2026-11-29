// What a run prints in the terminal: one section for the code checks and one for the AI review, each problem on a short line with its place, and the verdict last, where people and build logs look.
import { basename } from 'node:path'
import { COPY } from './report/copy.js'
import { RULES, titleFor } from './report/rules.js'
import type { Finding, Report } from './report/types.js'
import { codeRan, foundBy, modelRan, nothingChecked } from './report/verdict.js'

export interface Summary {
  /** Where the report page was saved, as the person would type it. */
  reportPath: string
  /** The targets as the person typed them, for the command that adds the AI review. */
  typed: string
  /** Lines about the AI review that are not in the report: no agent set, the agent failed, its answer was turned away. */
  notes?: string[]
  /** True when the person asked for a review, so the line suggesting one is left out. */
  asked?: boolean
  /** The agent that answered and how long it took. Absent when the answer was pasted back. */
  ran?: { agent: string; seconds: number }
  allowEmpty?: boolean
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

/** The first sentence of a finding, without its full stop. The rest is in the report. */
const firstSentence = (text: string) =>
  (/^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text).replace(/\.$/, '')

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
  const rows = findings.map((finding) => ({
    finding,
    text: firstSentence(finding.defect),
    place: placeOf(finding, report),
  }))
  // The places line up in one column when every problem and its place fit on a line.
  const column = Math.max(...rows.map((row) => row.text.length), 0)
  const together = rows.every((row) => column + 2 + row.place.length <= room)

  const lines: string[] = []
  for (const rule of RULES) {
    const mine = rows.filter((row) => row.finding.invariant === rule.name)
    if (mine.length === 0) continue
    lines.push(`  ${red('✗')} ${bold(titleFor(rule.name, byCode))}  ${faint(rule.name)}`)
    for (const row of mine) {
      if (together) lines.push(`      ${row.text.padEnd(column)}  ${row.place}`)
      else
        lines.push(
          ...wrap(row.text, room).map((line) => `      ${line}`),
          ...wrap(row.place, room).map((line) => `      ${line}`),
        )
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
  const found = findings.length
    ? pages.length > 1
      ? COPY.terminalProblemsOn(
          findings.length,
          new Set(findings.map((finding) => finding.page)).size,
          pages.length,
        )
      : COPY.problems(findings.length)
    : empty
      ? COPY.nothingToCheck
      : COPY.noProblems
  const lines = [`  ${bold(COPY.sectionCode)} · ${found.toLowerCase()} · ${COPY.codeDecides}`]
  lines.push(...listed(findings, report, true))

  const checks = report.checks ?? []
  const tally = TALLY.map(([status, words]) => {
    const n = checks.filter((result) => result.status === status).length
    // In a run with both, the rules code did not run were the agent's to check.
    const said = status === 'not-checked' && ai ? COPY.tallyLeftToAi : words
    return n ? `${n} ${said}` : ''
  }).filter(Boolean)
  lines.push(`    ${faint(`${COPY.tallyRules} ${tally.join(' · ')}`)}`)
  // An empty read says what it read, so the reason is on screen and not only in the report.
  if (empty && report.coverage)
    lines.push(...wrap(report.coverage, width() - 4).map((line) => `    ${line}`))
  if (report.since)
    lines.push(
      `    ${COPY.sinceShort(report.since.fixed.length, report.since.added.length, report.since.still)}`,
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
  lines.push(...listed(facts, report, false))
  if (opinions) lines.push(`  ${faint('◦')} ${COPY.opinionsInReport(opinions)}`)
  lines.push(`    ${faint(COPY.aiBy(summary.ran))}`)
  return lines
}

/** The last line: did the run pass? Only what code found decides it. */
function verdict(report: Report, codeFound: number, allowEmpty: boolean): string {
  if (!codeRan(report)) return `${faint('◦')} ${COPY.verdictAiOnly}`
  if (codeFound) return `${red('✗')} ${bold(COPY.verdictFailed(codeFound))}`
  if (nothingChecked(report))
    return allowEmpty
      ? `${green('✓')} ${COPY.verdictEmptyAllowed}`
      : `${yellow('–')} ${bold(COPY.notAPass)}`
  return `${green('✓')} ${bold(COPY.verdictPassed)}`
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
  const what = report.target.replace(/^https?:\/\//, '')
  const lines = [
    '',
    `  ${bold('FLOWIE')} · ${what}${pages.length > 1 ? ` · ${pages.length} pages` : ''}`,
    '',
  ]
  if (code) lines.push(...codeSection(report, codeFindings, ai), '')
  if (ai) lines.push(...aiSection(report, summary), '')
  for (const note of summary.notes ?? []) lines.push(`  ${note}`, '')

  const waiting = (report.checks ?? []).filter((result) => result.status === 'not-checked').length
  if (waiting && !ai && !summary.asked)
    lines.push(`  ${COPY.terminalWaiting(waiting)}`, `    ${COPY.reviewCommand(summary.typed)}`, '')

  lines.push(
    `  ${verdict(report, codeFindings.length, Boolean(summary.allowEmpty))}`,
    `  ${faint(`${COPY.reportAt}`)} ${opener()} ${summary.reportPath}`,
    '',
  )
  return lines.join('\n')
}
