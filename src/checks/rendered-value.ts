// rendered-value as code: every value on screen is a real value, never the code's word for a missing one. Catches undefined, NaN, [object Object], Invalid Date, null, an unfilled template tag (${name}, {name}, {0}, %s, %d, %@), placeholder copy (Lorem ipsum, TODO, FIXME) and a raw translation key that reached the screen.
import type { El } from '../page/read.js'
import { codeFinding, type Check } from './check.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'

/** The words code prints for a value that never arrived, each with what belongs in its place. */
const LEAKS: [string, string][] = [
  ['undefined', 'value'],
  ['[object Object]', 'value'],
  ['NaN', 'number'],
  ['Invalid Date', 'date'],
]

/** An unfilled template tag: {{name}}, {{ user.firstName }}, ${user.name}, {name}, a numbered {0}, a format string's %s, %d or %@. */
const TEMPLATE =
  /\{\{\s*[\w.]+\s*\}\}|\$\{\s*[\w.]+\s*\}|\{(?:[A-Za-z_][\w.]*|\d+)\}|(?<![\w%])%[sd@](?![A-Za-z])/

/** Placeholder copy: Lorem ipsum, and a TODO or FIXME note in capitals. TBD is left alone: it can be the real value (a date not yet set). */
const PLACEHOLDER = /\b[Ll]orem ipsum\b|\b(?:TODO|FIXME)\b/

/** A raw translation key: three or more parts joined by dots, each starting with a letter (invite.toast.success). */
const KEY = /^[A-Za-z][\w-]*(?:\.[A-Za-z][\w-]*){2,}$/

/** Endings that make dotted text a file or a web address, not a key. */
const NOT_KEY = new Set(
  (
    'com org net edu gov io dev app ai co uk us de fr ca au nl eu me info biz example test local ' +
    'html htm css js mjs cjs ts tsx jsx json md txt csv xml yml yaml pdf png jpg jpeg gif svg webp zip'
  ).split(' '),
)

const isKey = (word: string) =>
  KEY.test(word) && !NOT_KEY.has(word.slice(word.lastIndexOf('.') + 1).toLowerCase())

/** Tags whose text is code shown on purpose, as on a page about code. */
const CODE = new Set(['code', 'pre', 'kbd', 'samp', 'var', 'textarea'])

/** A value sits in a short piece of text. A sentence that mentions these words is prose, and is left alone. */
const SHORT = 4

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function inCode(el: El): boolean {
  for (let up: El | undefined = el; up; up = up.parent) if (CODE.has(up.tag)) return true
  return false
}

/** An element whose text is its own: no child of it holds text. Every value on a page sits in one. */
const leaf = (el: El) => el.text !== '' && !el.children.some((child) => child.text)

export const renderedValue: Check = (page) => {
  const pieces = page.all.filter((el) => leaf(el) && !inCode(el))
  const findings = []
  for (const el of pieces) {
    const text = el.text
    // What this rule says about one piece of text; codeFinding fills in the rest.
    const said = (defect: string, about: string) =>
      codeFinding({
        invariant: 'rendered-value',
        location: WORDS.where(WORDS.rendered.name(text), el, page),
        defect,
        consequence: WORDS.rendered.consequence,
        fix: WORDS.rendered.fix,
        key: keyFor(about, text),
      })
    const tag = TEMPLATE.exec(text)
    if (tag) {
      findings.push(said(WORDS.rendered.template(tag[0]), tag[0]))
      continue
    }
    const filler = PLACEHOLDER.exec(text)
    if (filler) {
      findings.push(
        codeFinding({
          invariant: 'rendered-value',
          location: WORDS.where(WORDS.rendered.name(text), el, page),
          defect: WORDS.rendered.placeholder(filler[0]),
          consequence: WORDS.rendered.placeholderConsequence,
          fix: WORDS.rendered.placeholderFix,
          key: keyFor(filler[0], text),
        }),
      )
      continue
    }
    // "null" is a word in a sentence ("a null result"); it is a leak only when it is all there is.
    if (text === 'null') {
      findings.push(said(WORDS.rendered.leak('null', 'value', text), 'null'))
      continue
    }
    if (text.split(' ').length > SHORT) continue
    const key = text.split(' ').find(isKey)
    if (key) {
      findings.push(
        codeFinding({
          invariant: 'rendered-value',
          location: WORDS.where(WORDS.rendered.name(text), el, page),
          defect: WORDS.rendered.key(key),
          consequence: WORDS.rendered.keyConsequence,
          fix: WORDS.rendered.keyFix,
          key: keyFor(key, text),
        }),
      )
      continue
    }
    const leak = LEAKS.find(([word]) => new RegExp(`(^|\\s)${escape(word)}(?=\\s|$)`).test(text))
    if (leak) findings.push(said(WORDS.rendered.leak(leak[0], leak[1], text), leak[0]))
  }

  if (pieces.length === 0)
    return {
      findings,
      result: { rule: 'rendered-value', status: 'nothing-to-check', summary: WORDS.rendered.none },
    }
  if (findings.length)
    return {
      findings,
      result: {
        rule: 'rendered-value',
        status: 'failed',
        summary: WORDS.rendered.failed(pieces.length, findings.length),
      },
    }
  return {
    findings,
    result: {
      rule: 'rendered-value',
      status: 'passed',
      checked: [{ what: WORDS.rendered.passed(pieces.length), where: WORDS.wholePage(page) }],
    },
  }
}
