// Runs the code checks on one page, from a file or a live URL, and returns a FLOWIE report. No model is used and nothing is written.
import { readFileSync } from 'node:fs'
import { controlHasEffect } from './control-has-effect.js'
import { countParity } from './count-parity.js'
import { findGroups, type Group } from './groups.js'
import { indexedOrder } from './indexed-order.js'
import { labelParity } from './label-parity.js'
import { readUrl } from '../page/browser.js'
import { readPage, type Page } from '../page/read.js'
import { RULES } from '../report/rules.js'
import type { Finding, Report, RuleResult, Severity } from '../report/types.js'

export interface Outcome {
  result: RuleResult
  findings: Omit<Finding, 'id'>[]
}
export type Check = (page: Page, groups: Group[]) => Outcome

/** The rules that run as code so far. Every other rule is reported as not checked. */
const CHECKS: Record<string, Check> = {
  'label-parity': labelParity,
  'count-parity': countParity,
  'indexed-order': indexedOrder,
  'control-has-effect': controlHasEffect,
}

const RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 }

function scriptVersion(): string {
  const manifest = JSON.parse(
    readFileSync(new URL('../../manifest.json', import.meta.url), 'utf8'),
  ) as { current_version?: string }
  return manifest.current_version ?? ''
}

/**
 * `target` is the path as the person typed it and `date` is when the run happened. Both are passed in,
 * so the same file always gives the same report, byte for byte, apart from that one time.
 */
export function checkFile(path: string, target: string, date: string): Report {
  const page = readPage(path)
  return checkPage(page, target, 'files', `Read 1 file: ${page.name}.`, date)
}

/** The same checks on a live page, read in a real browser. */
export function checkUrl(url: string, date: string): Report {
  const page = readUrl(url)
  return checkPage(page, url, 'url', `Read 1 page in a browser: ${page.name}.`, date)
}

function checkPage(
  page: Page,
  target: string,
  targetType: string,
  coverage: string,
  date: string,
): Report {
  const groups = findGroups(page)

  const checks: RuleResult[] = []
  const found: Omit<Finding, 'id'>[] = []
  for (const rule of RULES) {
    const check = CHECKS[rule.name]
    if (!check) {
      checks.push({ rule: rule.name, status: 'not-checked' })
      continue
    }
    const outcome = check(page, groups)
    checks.push(outcome.result)
    found.push(...outcome.findings)
  }

  // Worst first, as the contract asks. The sort is stable, so equal findings keep rule and file order.
  const findings = [...found]
    .sort((a, b) => RANK[b.severity] - RANK[a.severity])
    .map((finding, index) => ({ id: `F${index + 1}`, ...finding }))
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const finding of findings) counts[finding.severity] += 1

  return {
    tool: 'FLOWIE',
    script_version: scriptVersion(),
    contract_version: '1.2',
    target,
    target_type: targetType,
    lens: 'all',
    timestamp: date,
    engine: 'code',
    invariant_failures: findings.length,
    counts,
    findings,
    coverage,
    checks,
  }
}
