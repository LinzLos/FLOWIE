// count-parity as code: every entry in a menu or tab strip must have a section to open, and a section that sits among the ones a menu lists must have an entry too.
import type { Check } from './run.js'
import { headingOf, inPageId, type Group } from './groups.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { El, Page } from '../page/read.js'
import type { Checked } from '../report/types.js'

/** Every id an in-page link or tab on the page points at: a section with one of these has a way in. */
function linkedIds(groups: Group[], page: Page): Set<string> {
  const ids = new Set(groups.flatMap((group) => group.entries.map((entry) => entry.targetId)))
  for (const el of page.all) {
    const id = el.tag === 'a' ? inPageId(el.attrs.href) : undefined
    if (id !== undefined) ids.add(id)
  }
  return ids
}

/**
 * The sections a menu leaves out, only where that is certain enough to say: the sections the menu lists
 * are all the same kind of element under one parent, and the left-out one is another of them, between
 * the first and the last listed, with a heading, shown, and with no link to it anywhere on the page.
 * A hero before the menu's first section or a closing section after its last is never counted.
 */
function unlisted(group: Group, page: Page, linked: Set<string>): El[] {
  const targets = group.entries.flatMap((entry) => (entry.target ? [entry.target] : []))
  const first = targets[0]
  if (targets.length < 2 || !first?.parent) return []
  const { parent, tag } = { parent: first.parent, tag: first.tag }
  if (targets.some((target) => target.parent !== parent || target.tag !== tag)) return []
  const siblings = parent.children.filter((child) => child.tag === tag)
  const at = targets.map((target) => siblings.indexOf(target))
  return siblings
    .slice(Math.min(...at) + 1, Math.max(...at))
    .filter(
      (section) =>
        !targets.includes(section) &&
        !(section.attrs.id && linked.has(section.attrs.id)) &&
        section.attrs.hidden === undefined &&
        section.attrs['aria-hidden'] !== 'true' &&
        headingOf(section, page) !== undefined,
    )
}

export const countParity: Check = (page, groups) => {
  const findings = []
  const checked: Checked[] = []
  const linked = linkedIds(groups, page)
  // A menu shown twice (top and bottom of the page) leaves out the same section once, not twice.
  const reported = new Set<El>()
  let entries = 0
  let sections = 0
  let missingCount = 0
  for (const group of groups) {
    const found = new Set(group.entries.filter((entry) => entry.target).map((e) => e.targetId))
    // "#top" or an <a name> marker is somewhere to go, not a section the menu is missing.
    const missing = group.entries.filter((entry) => !entry.target && !entry.place)
    entries += group.entries.length
    sections += found.size
    missingCount += missing.length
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
    const left = unlisted(group, page, linked).filter((section) => !reported.has(section))
    for (const section of left) {
      reported.add(section)
      const heading = headingOf(section, page)!
      findings.push({
        invariant: 'count-parity',
        kind: 'deterministic' as const,
        // Leaving a section out of a menu is sometimes meant, so it is a warning.
        severity: 'low' as const,
        location: WORDS.where(WORDS.count.sectionName(heading), section, page),
        defect: WORDS.count.unlisted(group, heading, found.size),
        consequence: WORDS.count.unlistedConsequence(group),
        source: 'flowie',
        verified: true,
        fix: WORDS.count.unlistedFix(group),
        key: keyFor(heading, section.attrs.id ?? ''),
      })
    }
    if (missing.length === 0 && left.length === 0)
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
        summary: WORDS.count.failed(entries, sections, missingCount, reported.size),
      },
    }
  return { findings, result: { rule: 'count-parity', status: 'passed', checked } }
}
