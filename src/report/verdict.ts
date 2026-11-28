// One question the command, the terminal and the report page all ask about a report: did the code checks look at anything?
import type { Report } from './types.js'

/** True when the code checks ran and not one of them found anything to look at. That is not a pass. */
export function nothingChecked(report: Report): boolean {
  const ran = (report.checks ?? []).filter((result) => result.status !== 'not-checked')
  return ran.length > 0 && ran.every((result) => result.status === 'nothing-to-check')
}
