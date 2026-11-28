// Runs the code checks on one HTML file and returns a FLOWIE report. No model is used and nothing is written.
import { readFileSync } from 'node:fs'
import { countParity } from './count-parity.js'
import { findGroups, type Group } from './groups.js'
import { labelParity } from './label-parity.js'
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
}

const RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 }

function scriptVersion(): string {
  const manifest = JSON.parse(
    readFileSync(new URL('../../manifest.json', import.meta.url), 'utf8'),
  ) as { current_version?: string }
  return manifest.current_version ?? ''
}

/**
 * `target` is the path as the person typed it and `date` is today as YYYY-MM-DD. Both are passed in,
 * so the same file on the same day always gives the same report, byte for byte.
 */
export function checkFile(path: string, target: string, date: string): Report {
  const page = readPage(path)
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
    contract_version: '1.1',
    target,
    target_type: 'files',
    lens: 'all',
    timestamp: date,
    engine: 'code',
    invariant_failures: findings.length,
    counts,
    findings,
    coverage: `Read 1 file: ${page.name}.`,
    checks,
  }
}
