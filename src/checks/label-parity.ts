// label-parity as code: the words on a tab or menu link must appear in the heading of the section it opens.
import { headingOf, type Group } from './groups.js'
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { Checked } from '../report/types.js'

/** The words of a label or heading, lower-cased, with punctuation and spacing dropped. */
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** True when `inner`'s words appear in `outer`, together and in order. */
function contains(outer: string[], inner: string[]): boolean {
  if (inner.length === 0) return false
  for (let start = 0; start + inner.length <= outer.length; start++)
    if (inner.every((word, index) => outer[start + index] === word)) return true
  return false
}

/**
 * A label matches its heading when one holds the other's words: "Pricing" matches "Simple pricing",
 * "Billing" does not match "Payments". The reader has to be able to find the word they clicked.
 */
export function sameWords(label: string, heading: string): boolean {
  const a = words(label)
  const b = words(heading)
  return contains(a, b) || contains(b, a)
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
    const wrong = pairs.filter(({ entry, heading }) => !sameWords(entry.label, heading))
    for (const { entry, heading } of wrong)
      findings.push({
        invariant: 'label-parity',
        kind: 'deterministic' as const,
        severity: 'medium' as const,
        location: WORDS.where(WORDS.entryName(group, entry), entry.el, page),
        defect: WORDS.label.defect(group, entry.label, heading),
        consequence: WORDS.label.consequence(entry.label, heading),
        source: 'flowie',
        verified: true,
        fix: WORDS.label.fix,
        key: keyFor(entry.label, `#${entry.targetId}`),
      })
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
