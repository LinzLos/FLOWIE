// Questions the command, the terminal, the history and the report page all ask about a report: what ran, who found each finding, and did the code checks look at anything?
import type { Finding, Report } from './types.js'

/** True when the code checks ran and found nothing to look at, on the page or on any one page of several. That is not a pass. */
export function nothingChecked(report: Report): boolean {
  if (report.unchecked?.length) return true
  const ran = (report.checks ?? []).filter((result) => result.status !== 'not-checked')
  return ran.length > 0 && ran.every((result) => result.status === 'nothing-to-check')
}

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
