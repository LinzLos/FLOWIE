// enumeration-order as code: a heading that names two or more things ("Inflow vs. Outflow") must be followed by those things in the order it names them.
import type { El, Page } from '../page/read.js'
import { labelsIn, plain } from './labels.js'
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { Checked } from '../report/types.js'

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
/** The words that join the items of a list in a heading. Anything else between two names ("by", "for") is not a list. */
const JOINERS = new Set(['vs', 'vs.', 'versus', 'and', '&', ',', ', and', '/', 'or'])

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Everything a heading sits above: what follows it inside its own box, up to the next heading of the same or a higher level. */
function below(heading: El): El[] {
  const siblings = heading.parent?.children ?? []
  const level = HEADINGS.indexOf(heading.tag)
  const rest: El[] = []
  for (const sibling of siblings.slice(siblings.indexOf(heading) + 1)) {
    const other = HEADINGS.indexOf(sibling.tag)
    if (other !== -1 && other <= level) break
    rest.push(sibling)
  }
  return rest
}

interface Named {
  /** The label as the page shows it. */
  label: string
  /** Where the name starts and ends in the heading. */
  start: number
  end: number
  /** Its place among everything below the heading. */
  place: number
}

/**
 * The names a heading lists that also appear as labels below it, in heading order. Only names joined
 * by a list word count: in "Received vs. Cleared by specialist", Received and Cleared are a list and
 * "specialist" is not part of it.
 */
function listed(heading: El, page: Page): Named[] {
  const labels = below(heading).flatMap((el) => [el, ...labelsIn(el)])
  const found = new Map<string, Named>()
  for (const label of labels) {
    const name = plain(label.text)
    if (!name || found.has(name) || label.children.some((child) => child.text !== '')) continue
    if (label.text.split(/\s+/).length > 4) continue
    const match = new RegExp(
      `(?<![\\p{L}\\p{N}])${escaped(name).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`,
      'iu',
    ).exec(heading.text)
    if (!match) continue
    found.set(name, {
      label: label.text,
      start: match.index,
      end: match.index + match[0].length,
      place: page.all.indexOf(label),
    })
  }
  const inHeading = [...found.values()].sort((a, b) => a.start - b.start)

  // The longest run of names with nothing but a list word between each pair.
  let best: Named[] = []
  let run: Named[] = []
  for (const name of inHeading) {
    const last = run[run.length - 1]
    const between = last ? heading.text.slice(last.end, name.start).trim().toLowerCase() : ''
    run = last && JOINERS.has(between) ? [...run, name] : [name]
    if (run.length > best.length) best = run
  }
  return best.length >= 2 ? best : []
}

export const enumerationOrder: Check = (page) => {
  const findings = []
  const checked: Checked[] = []
  for (const heading of page.all.filter((el) => HEADINGS.includes(el.tag))) {
    const names = listed(heading, page)
    if (names.length === 0) continue
    const shown = [...names].sort((a, b) => a.place - b.place)
    const where = WORDS.where(`"${heading.text}" heading`, heading, page)
    if (shown.every((name, index) => name === names[index])) {
      checked.push({
        what: WORDS.listed.passed(heading.text),
        detail: WORDS.inOrder(names.map((name) => name.label)),
        where,
      })
      continue
    }
    findings.push({
      invariant: 'enumeration-order',
      kind: 'deterministic' as const,
      severity: 'medium' as const,
      location: where,
      defect: WORDS.listed.defect(
        heading.text,
        shown.map((name) => name.label),
      ),
      consequence: WORDS.listed.consequence,
      source: 'flowie',
      verified: true,
      fix: WORDS.listed.fix,
      key: keyFor(heading.text),
    })
  }

  if (findings.length)
    return {
      findings,
      result: {
        rule: 'enumeration-order',
        status: 'failed',
        summary: WORDS.listed.failed(findings.length + checked.length, findings.length),
      },
    }
  if (checked.length === 0)
    return {
      findings,
      result: { rule: 'enumeration-order', status: 'nothing-to-check', summary: WORDS.listed.none },
    }
  return { findings, result: { rule: 'enumeration-order', status: 'passed', checked } }
}
