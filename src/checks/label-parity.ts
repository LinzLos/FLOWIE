// label-parity as code: the words on a tab or menu link must be the words of the section it opens: its heading, or the short label shown above the heading. Different words fail; the same words plus more are a warning.
import { headingOf, type Group } from './groups.js'
import { HEADINGS, descendants, type El } from '../page/read.js'
import { codeFinding, type Check } from './check.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { Checked } from '../report/types.js'

/** The words of a label or heading as written, with punctuation and spacing dropped. "Don't" stays one word. */
const words = (text: string): string[] => text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? []

/** A word that is only a number: "1", "2024". */
const isNumber = (word: string) => /^\p{N}+$/u.test(word)

/** A label sitting above a heading is a few words long. */
const LABEL_WORDS = 6

/**
 * The short labels a section shows above its heading, as a reader sees them on arriving: "the spark"
 * above "The mod never happened." A page that names its sections this way and puts the same words in
 * its menu is consistent, so a menu entry matching such a label matches its section. Only text before
 * the section's first heading counts, and only short pieces that hold no other element with text.
 */
function labelsAbove(target: El): string[] {
  if (HEADINGS.has(target.tag)) return []
  const inside = descendants(target)
  const heading = inside.findIndex((el) => HEADINGS.has(el.tag) || el.attrs.role === 'heading')
  if (heading <= 0) return []
  return inside
    .slice(0, heading)
    .filter((el) => el.text && el.tag !== 'a' && !el.children.some((child) => child.text))
    .map((el) => el.text)
    .filter((text) => words(text).length <= LABEL_WORDS)
}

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
  let [a, b] = [words(label), words(heading)]
  // A label and a heading made only of symbols ("★", "→") have no words to compare, so their symbols are compared.
  if (a.length === 0 && b.length === 0) {
    const bare = (text: string) => text.replace(/\s+/g, '')
    return bare(label) === bare(heading) ? { kind: 'same' } : { kind: 'different' }
  }
  // A number on one side only is a step, a count or a badge, not part of the name: "1. Profile" is
  // "Profile", and "Inbox 3" is "Inbox". When both sides have numbers they are compared: "Top 10" is not "Top 5".
  if (!a.some(isNumber) || !b.some(isNumber)) {
    a = a.filter((word) => !isNumber(word))
    b = b.filter((word) => !isNumber(word))
  }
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
      const above = entry.target ? labelsAbove(entry.target) : []
      if (above.some((label) => compareLabel(entry.label, label).kind === 'same')) return []
      const match = compareLabel(entry.label, heading)
      return match.kind === 'same' ? [] : [{ entry, heading, match }]
    })
    for (const { entry, heading, match } of wrong) {
      // A partial match is a warning: close, but not the same words, so it is listed to fix and does not fail the build.
      const partial = match.kind === 'partial'
      findings.push(
        codeFinding({
          invariant: 'label-parity',
          severity: partial ? 'low' : 'medium',
          location: WORDS.where(WORDS.entryName(group, entry), entry.el, page),
          defect: partial
            ? WORDS.label.partial(group, entry.label, heading, match.extra)
            : WORDS.label.defect(group, entry.label, heading),
          consequence: partial
            ? WORDS.label.partialConsequence(entry.label, heading)
            : WORDS.label.consequence(entry.label, heading),
          fix: partial ? WORDS.label.partialFix(group) : WORDS.label.fix,
          key: keyFor(entry.label, `#${entry.targetId}`),
        }),
      )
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
