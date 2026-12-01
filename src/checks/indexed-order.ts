// indexed-order as code: a menu or tab strip must list its sections in the order the page shows them.
import type { Entry, Group } from './groups.js'
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { Checked } from '../report/types.js'

/**
 * The fewest entries that have to move for the rest to be in order: everything outside the longest
 * run that already rises. When two runs tie, the one ending later in the menu is kept, every time.
 */
function outOfOrder(positions: number[]): Set<number> {
  const best = positions.map(() => 1)
  const before = positions.map(() => -1)
  for (let i = 0; i < positions.length; i++)
    for (let j = 0; j < i; j++)
      if (positions[j]! < positions[i]! && best[j]! + 1 > best[i]!) {
        best[i] = best[j]! + 1
        before[i] = j
      }
  let end = 0
  for (let i = 0; i < best.length; i++) if (best[i]! >= best[end]!) end = i
  const moved = new Set(positions.map((_, index) => index))
  for (let i = end; i !== -1; i = before[i]!) moved.delete(i)
  return moved
}

export const indexedOrder: Check = (page, groups) => {
  const findings = []
  const checked: Checked[] = []
  let compared = 0
  for (const group of groups) {
    // Each section once, at the first entry that opens it.
    const seen = new Set<string>()
    const entries = group.entries.filter((entry): entry is Entry & { target: object } => {
      if (!entry.target || seen.has(entry.targetId)) return false
      seen.add(entry.targetId)
      return true
    })
    if (entries.length < 2) continue
    compared += entries.length

    const place = entries.map((entry) => page.all.indexOf(entry.target!))
    const sorted = [...place].sort((a, b) => a - b)
    const moved = outOfOrder(place)
    for (const index of moved) {
      const entry = entries[index]!
      findings.push({
        invariant: 'indexed-order',
        kind: 'deterministic' as const,
        severity: 'medium' as const,
        location: WORDS.where(WORDS.entryName(group, entry), entry.el, page),
        defect: WORDS.order.defect(
          group,
          entry.label,
          index + 1,
          sorted.indexOf(place[index]!) + 1,
        ),
        consequence: WORDS.order.consequence(group),
        source: 'flowie',
        verified: true,
        fix: WORDS.order.fix(group),
        // The problem is the menu's order, not the entry blamed for it: which entry is blamed can change
        // when an unrelated one is added, so the key names the menu, and a run's moves are matched one for one.
        key: keyFor(group.kind, group.name ?? `${groups.indexOf(group) + 1}`),
      })
    }
    if (moved.size === 0) checked.push(passedGroup(group, entries, page))
  }

  if (compared === 0)
    return {
      findings,
      result: {
        rule: 'indexed-order',
        status: 'nothing-to-check',
        summary: groups.length ? WORDS.order.tooFew : WORDS.noGroups,
      },
    }
  if (findings.length)
    return {
      findings,
      result: {
        rule: 'indexed-order',
        status: 'failed',
        summary: WORDS.order.failed(compared, findings.length),
      },
    }
  return { findings, result: { rule: 'indexed-order', status: 'passed', checked } }
}

function passedGroup(group: Group, entries: Entry[], page: Parameters<Check>[0]): Checked {
  return {
    what: WORDS.order.passed(group, entries.length),
    detail: WORDS.inOrder(entries.map((entry) => entry.label).filter(Boolean)),
    where: WORDS.where(WORDS.groupName(group), group.el, page),
  }
}
