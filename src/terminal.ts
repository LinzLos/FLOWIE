// What a run prints in the terminal: the verdict, each problem with its rule and place, the tally, the AI review when one ran, and where the report page is.
import { COPY } from './report/copy.js'
import { RULES, titleFor } from './report/rules.js'
import type { Finding, Report } from './report/types.js'
import { codeRan, foundBy, modelRan, nothingChecked } from './report/verdict.js'

/** In a run of several pages, a live page's location does not say which page, so the page is put in front. */
const placeOf = (finding: Finding) =>
  finding.page && !finding.location.includes(finding.page)
    ? `${finding.page} · ${finding.location}`
    : finding.location

const TALLY = [
  ['failed', 'failed'],
  ['passed', 'passed'],
  ['nothing-to-check', 'nothing to check'],
  ['not-checked', 'not checked'],
] as const

/** The problems under each rule, in the rules' own order. */
function listed(findings: Finding[], byCode: boolean): string[] {
  const lines: string[] = []
  for (const rule of RULES) {
    const mine = findings.filter((finding) => finding.invariant === rule.name)
    if (mine.length === 0) continue
    lines.push(`  ✗ ${titleFor(rule.name, byCode).padEnd(40)} ${rule.name}`)
    for (const finding of mine)
      lines.push(`      ${finding.defect.replace(/\.$/, '')}`, `      ${placeOf(finding)}`, '')
  }
  return lines
}

/**
 * `notes` are lines about the AI review that could not be put in the report: no agent set, the
 * agent failed, or its answer was turned away. `asked` is true when the person asked for a review.
 */
export function terminalSummary(
  report: Report,
  reportPath: string,
  typed: string,
  notes: string[] = [],
  asked = false,
): string {
  const facts = report.findings.filter((finding) => finding.kind === 'deterministic')
  const findings = facts.filter((finding) => foundBy(report, finding) === 'code')
  const aiFacts = facts.filter((finding) => foundBy(report, finding) === 'model')
  const opinions = report.findings.length - facts.length
  const code = codeRan(report)
  const ai = modelRan(report)
  const empty = nothingChecked(report)
  const verdict = findings.length
    ? COPY.problems(findings.length)
    : empty
      ? COPY.nothingToCheck
      : COPY.noProblems
  const head = !code
    ? COPY.sectionAi
    : ai
      ? `${COPY.sectionCode.toLowerCase()}: ${verdict.toLowerCase()}`
      : `${verdict.toLowerCase()} · ${COPY.tagCode.toLowerCase()}`
  const lines = ['', `  FLOWIE · ${head}`, '']

  const checks = report.checks ?? []
  if (code) {
    lines.push(...listed(findings, true))
    const tally = TALLY.map(([status, words]) => {
      const n = checks.filter((result) => result.status === status).length
      // In a run with both, the rules code did not run were the agent's to check.
      const said = status === 'not-checked' && ai ? COPY.tallyLeftToAi : words
      return n ? `${n} ${said}` : ''
    }).filter(Boolean)
    lines.push(`  ${tally.join(' · ')}`)
    // An empty read says what it read, so the reason is on screen and not only in the report.
    if (empty && report.coverage) lines.push(`  ${report.coverage}`)
  }
  if (ai) {
    if (code) lines.push('')
    lines.push(`  ${COPY.aiLine(aiFacts.length, opinions)}`, '', ...listed(aiFacts, false))
    lines.push(`  ${COPY.aiNeverFails}`)
  }
  if (report.since)
    lines.push(
      `  ${COPY.sinceShort(report.since.fixed.length, report.since.added.length, report.since.still)}`,
    )
  lines.push(`  Report: ${reportPath}`)
  for (const note of notes) lines.push('', `  ${note}`)

  const waiting = checks.filter((result) => result.status === 'not-checked').length
  if (waiting && !ai && !asked)
    lines.push('', `  ${COPY.terminalWaiting(waiting)}`, `  ${COPY.reviewCommand(typed)}`)
  return [...lines, ''].join('\n')
}
