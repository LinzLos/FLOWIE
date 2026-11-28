// What a run prints in the terminal: the verdict, each problem with its rule and place, the tally, and where the report page is.
import { COPY } from './report/copy.js'
import { RULES, titleFor } from './report/rules.js'
import type { Report } from './report/types.js'
import { nothingChecked } from './report/verdict.js'

const TALLY = [
  ['failed', 'failed'],
  ['passed', 'passed'],
  ['nothing-to-check', 'nothing to check'],
  ['not-checked', 'not checked'],
] as const

export function terminalSummary(report: Report, reportPath: string, typed: string): string {
  const findings = report.findings.filter((finding) => finding.kind === 'deterministic')
  const empty = nothingChecked(report)
  const verdict = findings.length
    ? COPY.problems(findings.length)
    : empty
      ? COPY.nothingToCheck
      : COPY.noProblems
  const lines = ['', `  FLOWIE · ${verdict.toLowerCase()} · ${COPY.tagCode.toLowerCase()}`, '']

  for (const rule of RULES) {
    const mine = findings.filter((finding) => finding.invariant === rule.name)
    if (mine.length === 0) continue
    lines.push(`  ✗ ${titleFor(rule.name, true).padEnd(40)} ${rule.name}`)
    for (const finding of mine)
      lines.push(`      ${finding.defect.replace(/\.$/, '')}`, `      ${finding.location}`, '')
  }

  const checks = report.checks ?? []
  const tally = TALLY.map(([status, words]) => {
    const n = checks.filter((result) => result.status === status).length
    return n ? `${n} ${words}` : ''
  }).filter(Boolean)
  lines.push(`  ${tally.join(' · ')}`)
  // An empty read says what it read, so the reason is on screen and not only in the report.
  if (empty && report.coverage) lines.push(`  ${report.coverage}`)
  if (report.since)
    lines.push(
      `  ${COPY.sinceShort(report.since.fixed.length, report.since.added.length, report.since.still)}`,
    )
  lines.push(`  Report: ${reportPath}`)

  const waiting = checks.filter((result) => result.status === 'not-checked').length
  if (waiting)
    lines.push('', `  ${COPY.terminalWaiting(waiting)}`, `  ${COPY.reviewCommand(typed)}`)
  return [...lines, ''].join('\n')
}
