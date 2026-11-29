// count-parity as code: every entry in a menu or tab strip must have a section to open.
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { Checked } from '../report/types.js'

export const countParity: Check = (page, groups) => {
  const findings = []
  const checked: Checked[] = []
  let entries = 0
  let sections = 0
  for (const group of groups) {
    const found = new Set(group.entries.filter((entry) => entry.target).map((e) => e.targetId))
    const missing = group.entries.filter((entry) => !entry.target)
    entries += group.entries.length
    sections += found.size
    for (const entry of missing)
      findings.push({
        invariant: 'count-parity',
        kind: 'deterministic' as const,
        severity: 'medium' as const,
        location: WORDS.where(WORDS.entryName(group, entry), entry.el, page),
        defect: WORDS.count.defect(group, entry),
        consequence: WORDS.count.consequence(group),
        source: 'flowie',
        verified: true,
        fix: WORDS.count.fix(group),
        key: keyFor(entry.label, `#${entry.targetId}`),
      })
    if (missing.length === 0)
      checked.push({
        what: WORDS.count.passed(group, found.size),
        detail: WORDS.labels(group),
        where: WORDS.where(WORDS.groupName(group), group.el, page),
      })
  }

  if (groups.length === 0)
    return {
      findings,
      result: { rule: 'count-parity', status: 'nothing-to-check', summary: WORDS.noGroups },
    }
  if (findings.length)
    return {
      findings,
      result: {
        rule: 'count-parity',
        status: 'failed',
        summary: WORDS.count.failed(entries, sections, findings.length),
      },
    }
  return { findings, result: { rule: 'count-parity', status: 'passed', checked } }
}
