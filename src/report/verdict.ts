// Questions the command, the terminal, the history and the report page all ask about a report: what ran, who found each finding, and did the code checks look at anything?
import type { Finding, Report } from './types.js'
import { COPY } from './copy.js'

/** True when the code checks ran and found nothing to look at, on the page or on any one page of several. That is not a pass. */
export function nothingChecked(report: Report): boolean {
  if (report.unchecked?.length) return true
  const ran = (report.checks ?? []).filter((result) => result.status !== 'not-checked')
  return ran.length > 0 && ran.every((result) => result.status === 'nothing-to-check')
}

/** True when the only rule with anything to check was rendered-value: the page is words alone, with no menu, link or listing heading. */
export function onlyText(report: Report): boolean {
  const ran = (report.checks ?? []).filter(
    (result) => result.status !== 'not-checked' && result.status !== 'nothing-to-check',
  )
  return ran.length > 0 && ran.every((result) => result.rule === 'rendered-value')
}

/** True when every page read was a sign-in page, so a clean result covers the sign-in only. */
export function onlySignIn(report: Report): boolean {
  const signIn = report.sign_in?.length ?? 0
  return signIn > 0 && signIn >= Math.max(report.pages?.length ?? 0, 1)
}

/** Severities from worst to least, as numbers: findings are listed worst first everywhere. */
export const RANK: Readonly<Record<string, number>> = { critical: 4, high: 3, medium: 2, low: 1 }

/**
 * A warning: a problem the code checks found that is reported, listed and tracked until fixed, but
 * does not fail the build unless the run asks for that (--strict). It is a finding of severity low.
 */
export const isWarning = (finding: Finding) => finding.severity === 'low'

/** A report with no engine named was written before the code checks existed, so it was a model run. */
export const codeRan = (report: Report) => report.engine === 'code' || report.engine === 'both'
export const modelRan = (report: Report) => report.engine !== 'code'

/** Who found a finding. In a run that used both, code owns the rules it ran and the model owns the rest. */
export function foundBy(report: Report, finding: Finding): 'code' | 'model' {
  if (finding.by) return finding.by
  if (!codeRan(report)) return 'model'
  if (!modelRan(report)) return 'code'
  if (finding.kind !== 'deterministic') return 'model'
  const check = (report.checks ?? []).find((result) => result.rule === finding.invariant)
  return check && check.status !== 'not-checked' ? 'code' : 'model'
}

/** Since the last run: the findings that changed between warning and error, as words ("1 now an error"). */
export function nowChanged(report: Report): string[] {
  const changed = new Set(report.since?.changed ?? [])
  const moved = report.findings.filter((finding) => changed.has(finding.id))
  const warnings = moved.filter(isWarning).length
  return COPY.nowChanged(moved.length - warnings, warnings)
}
