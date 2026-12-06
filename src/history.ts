// Keeps every run of the code checks in the output folder and compares a run with the one before it on the same target: what was fixed, what is new, what is still open.
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { realFolder, writeSafely } from './files.js'
import { conform } from './report/conform.js'
import type { Finding, Report, Since } from './report/types.js'
import { foundBy, isWarning } from './report/verdict.js'
import { parseUntrusted } from './untrusted.js'

const RUNS = 'runs'

/** A saved run is a few kilobytes. A file far bigger than that is not one of FLOWIE's. */
const RUN_LIMIT = 5 * 1024 * 1024

/**
 * How many runs of each target are kept. Enough to look back a long way; without a limit the folder grows
 * with every run, and every run reads it all (in CI, a cached folder grows for good).
 */
export const KEEP = 50

/** A short mark for a target, in the name of each of its saved runs, so its runs are found without reading the others. */
const markOf = (target: string) => createHash('sha256').update(target).digest('hex').slice(0, 8)

/** The names of a target's saved runs, oldest first. Two runs in one second keep the order they were saved in. */
function runNames(folder: string, target: string): string[] {
  const mark = markOf(target)
  const ours = new RegExp(`^[0-9A-Za-z-]+-${mark}(-[0-9]+)?\\.json$`)
  try {
    return readdirSync(join(folder, RUNS))
      .filter((name) => ours.test(name))
      .sort()
  } catch {
    return []
  }
}

/**
 * A finding's identity between runs: its page, its rule and what it is about (the tab and the section
 * it opens, say). Not its line, which moves when unrelated code is edited, and never its sentence,
 * which a later version may reword.
 */
const keyOf = (report: Report, finding: Finding) =>
  `${pageOf(report, finding)}\n${finding.invariant}\n${finding.key ?? ''}`

/** The page a finding is on. A run of one listed page does not repeat it on each finding. */
const pageOf = (report: Report, finding: Finding) =>
  finding.page ?? (report.pages?.length === 1 ? report.pages[0]! : '')

/** Two runs can be compared only if they checked a page in common. Runs that list no pages are of one page, named by the target. */
const overlap = (a: Report, b: Report) =>
  !a.pages || !b.pages || a.pages.some((page) => b.pages!.includes(page))

/** A run saved before findings carried an identity (and the tool's version) cannot be compared by identity, so it is not compared. */
const comparable = (run: Report) => Boolean(run.tool_version)

/** The rules code ran in a report. Only these can be compared between two runs. */
function rulesRun(report: Report): Set<string> {
  return new Set(
    (report.checks ?? [])
      .filter((result) => result.status !== 'not-checked')
      .map((result) => result.rule),
  )
}

/** When a run happened, as a number. Two timestamps can show the same moment with different offsets, so they are never compared as text. */
const timeOf = (report: Report) => Date.parse(report.timestamp) || 0

/**
 * Saves the run under runs/, named by its time and a short mark for its target. Two runs in the same
 * second, of the same target or different ones, each get their own file.
 */
export function saveRun(folder: string, report: Report): void {
  realFolder(folder)
  realFolder(join(folder, RUNS))
  const stamp = report.timestamp.replace(/[^0-9A-Za-z]+/g, '-')
  const mark = markOf(report.target)
  let name = `${stamp}-${mark}.json`
  for (let again = 2; existsSync(join(folder, RUNS, name)); again++)
    name = `${stamp}-${mark}-${again}.json`
  writeSafely(join(folder, RUNS, name), `${JSON.stringify(report, null, 2)}\n`)
  // The oldest runs of this target go once there are more than KEEP. Only FLOWIE's own plain files.
  const names = runNames(folder, report.target)
  for (const old of names.slice(0, Math.max(0, names.length - KEEP))) {
    const path = join(folder, RUNS, old)
    if (lstatSync(path).isFile()) rmSync(path)
  }
}

/**
 * Every saved run of a target, oldest first. Only a plain file that is a well-formed FLOWIE report
 * counts: a file that cannot be read, a link, or a file someone else put there that does not follow
 * the contract is skipped, never treated as a run.
 */
function savedRuns(folder: string, target: string): Report[] {
  const runs: Report[] = []
  // Sorted, so when two saved runs share a moment the one saved later wins, every time.
  for (const name of runNames(folder, target)) {
    try {
      const path = join(folder, RUNS, name)
      const file = lstatSync(path)
      if (!file.isFile() || file.size > RUN_LIMIT) continue
      const saved = parseUntrusted(readFileSync(path, 'utf8')) as Report
      if (saved.tool !== 'FLOWIE' || saved.target !== target) continue
      if (conform(saved).problems.length === 0) runs.push(saved)
    } catch {
      continue
    }
  }
  return runs
}

const latest = (runs: Report[]) =>
  runs.reduce<Report | undefined>(
    (best, run) => (!best || timeOf(run) >= timeOf(best) ? run : best),
    undefined,
  )

/** The most recent saved run of the same target that used the code checks, or none. Call it before saving the new run. */
export function previousRun(folder: string, report: Report): Report | undefined {
  return latest(
    savedRuns(folder, report.target).filter(
      (run) =>
        run.checks && comparable(run) && overlap(run, report) && timeOf(run) <= timeOf(report),
    ),
  )
}

/** The most recent saved run of a target in which an AI agent reviewed it, or none. A verify asks about that run's findings. */
export function previousReview(
  folder: string,
  target: string,
  pages?: string[],
): Report | undefined {
  // A run dated after now cannot be the one before this run: a clock set wrong, or a file put there.
  const now = Date.now()
  return latest(
    savedRuns(folder, target).filter(
      (run) =>
        run.engine !== 'code' &&
        timeOf(run) <= now &&
        (!pages || !run.pages || overlap(run, { pages } as Report)),
    ),
  )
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
        (!pages || pages.has(pageOf(report, finding))),
    )

  const before = new Map<string, Finding[]>()
  for (const finding of comparable(previous)) {
    const key = keyOf(previous, finding)
    const same = before.get(key)
    if (same) same.push(finding)
    else before.set(key, [finding])
  }

  const added: string[] = []
  const changed: string[] = []
  let still = 0
  for (const finding of comparable(current)) {
    const earlier = before.get(keyOf(current, finding))
    if (earlier?.length) {
      // A warning that is now an error (or the reverse) is the same problem, but it may change pass or fail.
      if (isWarning(earlier.shift()!) !== isWarning(finding)) changed.push(finding.id)
      else still += 1
    } else added.push(finding.id)
  }
  const fixed = [...before.values()].flat().map((finding) => ({
    invariant: finding.invariant,
    defect: finding.defect,
    location: finding.location,
    ...(pageOf(previous, finding) ? { page: pageOf(previous, finding) } : {}),
  }))
  // Two versions of the tool can disagree about an unchanged page, so the comparison says when that may be why.
  const from = previous.tool_version ?? 'an earlier version'
  const to = current.tool_version ?? ''
  return {
    previous: previous.timestamp,
    fixed,
    added,
    still,
    ...(changed.length ? { changed } : {}),
    ...(to && from !== to ? { checker: { from, to } } : {}),
  }
}
