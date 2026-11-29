// label-parity as code: the words on a tab or menu link must be the words of the heading of the section it opens. Different words fail; the same words plus more are a warning.
import { headingOf, type Group } from './groups.js'
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { Checked } from '../report/types.js'

/** The words of a label or heading as written, with punctuation and spacing dropped. */
const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? []

/** Where `inner`'s words appear in `outer`, together and in order, ignoring case; -1 when they do not. */
function placeIn(outer: string[], inner: string[]): number {
  if (inner.length === 0) return -1
  const low = (list: string[]) => list.map((word) => word.toLowerCase())
  const [o, n] = [low(outer), low(inner)]
  for (let start = 0; start + n.length <= o.length; start++)
    if (n.every((word, index) => o[start + index] === word)) return start
  return -1
}

export type Match = { kind: 'same' } | { kind: 'partial'; extra: string[] } | { kind: 'different' }

/**
 * How a label compares with the heading it opens. Same words: it matches. One holds the other's
 * words and more ("Pricing" and "Simple pricing"): a partial match, with the extra words named.
 * Otherwise ("Billing" and "Payments"): different. Case and punctuation do not count.
 */
export function compareLabel(label: string, heading: string): Match {
  const [a, b] = [words(label), words(heading)]
  if (a.length === b.length && placeIn(a, b) === 0) return { kind: 'same' }
  const [outer, inner] = a.length > b.length ? [a, b] : [b, a]
  const at = placeIn(outer, inner)
  if (at === -1) return { kind: 'different' }
  return { kind: 'partial', extra: [...outer.slice(0, at), ...outer.slice(at + inner.length)] }
}

export const labelParity: Check = (page, groups) => {
  const findings = []
  const checked: Checked[] = []
  let compared = 0
  for (const group of groups) {
    const pairs = group.entries.flatMap((entry) => {
      const heading = entry.target && entry.label ? headingOf(entry.target, page) : undefined
      return heading ? [{ entry, heading }] : []
    })
    if (pairs.length === 0) continue
    compared += pairs.length
    const wrong = pairs.flatMap(({ entry, heading }) => {
      const match = compareLabel(entry.label, heading)
      return match.kind === 'same' ? [] : [{ entry, heading, match }]
    })
    for (const { entry, heading, match } of wrong) {
      // A partial match is a warning: close, but not the same words, so it is listed to fix and does not fail the build.
      const partial = match.kind === 'partial'
      findings.push({
        invariant: 'label-parity',
        kind: 'deterministic' as const,
        severity: partial ? ('low' as const) : ('medium' as const),
        location: WORDS.where(WORDS.entryName(group, entry), entry.el, page),
        defect: partial
          ? WORDS.label.partial(group, entry.label, heading, match.extra)
          : WORDS.label.defect(group, entry.label, heading),
        consequence: partial
          ? WORDS.label.partialConsequence(entry.label, heading)
          : WORDS.label.consequence(entry.label, heading),
        source: 'flowie',
        verified: true,
        fix: partial ? WORDS.label.partialFix : WORDS.label.fix,
        key: keyFor(entry.label, `#${entry.targetId}`),
      })
    }
    if (wrong.length === 0) checked.push(passedGroup(group, pairs.length, page))
  }

  if (compared === 0)
    return {
      findings,
      result: {
        rule: 'label-parity',
        status: 'nothing-to-check',
        summary: groups.length ? WORDS.label.noHeadings : WORDS.noGroups,
      },
    }
  if (findings.length)
    return {
      findings,
      result: {
        rule: 'label-parity',
        status: 'failed',
        summary: WORDS.label.failed(compared, findings.length),
      },
    }
  return { findings, result: { rule: 'label-parity', status: 'passed', checked } }
}

function passedGroup(group: Group, compared: number, page: Parameters<Check>[0]): Checked {
  return {
    what: WORDS.label.passed(group, compared),
    detail: WORDS.labels(group),
    where: WORDS.where(WORDS.groupName(group), group.el, page),
  }
}
