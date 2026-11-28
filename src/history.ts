// Keeps every run of the code checks in the output folder and compares a run with the one before it on the same target: what was fixed, what is new, what is still open.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Finding, Report, Since } from './report/types.js'
import { foundBy } from './report/verdict.js'

const RUNS = 'runs'

/** A finding's identity between runs: its page, its rule and what it says. Not its line, which moves when unrelated code is edited. */
const keyOf = (finding: Finding) => `${finding.page ?? ''}\n${finding.invariant}\n${finding.defect}`

/** The rules code ran in a report. Only these can be compared between two runs. */
function rulesRun(report: Report): Set<string> {
  return new Set(
    (report.checks ?? [])
      .filter((result) => result.status !== 'not-checked')
      .map((result) => result.rule),
  )
}

/** Saves the run under runs/, named by its time, so earlier runs are never overwritten. */
export function saveRun(folder: string, report: Report): void {
  mkdirSync(join(folder, RUNS), { recursive: true })
  const name = `${report.timestamp.replace(/[^0-9A-Za-z]+/g, '-')}.json`
  writeFileSync(join(folder, RUNS, name), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
}

/** The most recent saved run of the same target that used the code checks, or none. */
export function previousRun(folder: string, report: Report): Report | undefined {
  let names: string[]
  try {
    names = readdirSync(join(folder, RUNS)).filter((name) => name.endsWith('.json'))
  } catch {
    return undefined
  }
  let latest: Report | undefined
  for (const name of names) {
    let saved: Report
    try {
      saved = JSON.parse(readFileSync(join(folder, RUNS, name), 'utf8')) as Report
    } catch {
      // A file that cannot be read is skipped, never treated as a run.
      continue
    }
    if (saved.tool !== 'FLOWIE' || saved.target !== report.target || !saved.checks) continue
    if (saved.timestamp >= report.timestamp) continue
    if (!latest || saved.timestamp > latest.timestamp) latest = saved
  }
  return latest
}

/**
 * What changed between two runs, counting only findings code found, under rules both runs checked.
 * Two findings that say the same thing on the same page are matched one for one, so three in the
 * earlier run and two now is one fixed.
 */
export function compare(previous: Report, current: Report): Since {
  const shared = rulesRun(previous)
  for (const rule of shared) if (!rulesRun(current).has(rule)) shared.delete(rule)
  // When both runs list their pages, only pages both covered are compared: a page left out is not a page fixed.
  const pages =
    previous.pages && current.pages
      ? new Set(previous.pages.filter((page) => current.pages!.includes(page)))
      : undefined
  const comparable = (report: Report) =>
    report.findings.filter(
      (finding) =>
        foundBy(report, finding) === 'code' &&
        shared.has(finding.invariant) &&
        (!pages || !finding.page || pages.has(finding.page)),
    )

  const before = new Map<string, Finding[]>()
  for (const finding of comparable(previous))
    before.set(keyOf(finding), [...(before.get(keyOf(finding)) ?? []), finding])

  const added: string[] = []
  let still = 0
  for (const finding of comparable(current)) {
    const earlier = before.get(keyOf(finding))
    if (earlier?.length) {
      earlier.shift()
      still += 1
    } else added.push(finding.id)
  }
  const fixed = [...before.values()].flat().map((finding) => ({
    invariant: finding.invariant,
    defect: finding.defect,
    location: finding.location,
    ...(finding.page ? { page: finding.page } : {}),
  }))
  return { previous: previous.timestamp, fixed, added, still }
}
