// rendered-value as code: every value on screen is a real value, never the code's word for a missing one. What it catches is one list, FAMILY, which the rules page, the tests and the script are all held to.
import type { El } from '../page/read.js'
import { codeFinding, type Check } from './check.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** One member of the family: text that stands in for a value that never arrived. */
interface Leak {
  /** Text it catches. The script must name it, and a test checks code flags it. */
  sample: string
  /** Looked for only in short text, since in a sentence it can be a real word. */
  short?: boolean
  /** The leaked text in a piece of text, if it is there. */
  find: (text: string) => string | undefined
  /** What the finding says. */
  say: (found: string, text: string) => { defect: string; consequence: string; fix: string }
}

const first = (pattern: RegExp) => (text: string) => pattern.exec(text)?.[0]

/** An unfilled template tag, in text of any length. */
const tag = (sample: string, pattern: RegExp): Leak => ({
  sample,
  find: first(pattern),
  say: (found) => ({
    defect: WORDS.rendered.template(found),
    consequence: WORDS.rendered.consequence,
    fix: WORDS.rendered.fix,
  }),
})

/** Placeholder copy, in text of any length. */
const filler = (sample: string, pattern: RegExp): Leak => ({
  sample,
  find: first(pattern),
  say: (found) => ({
    defect: WORDS.rendered.placeholder(found),
    consequence: WORDS.rendered.placeholderConsequence,
    fix: WORDS.rendered.placeholderFix,
  }),
})

/** The word code prints for a missing value, as a word of short text; what belongs in its place. */
const word = (sample: string, what: string): Leak => ({
  sample,
  short: true,
  find: first(new RegExp(`(?<=^|\\s)${escape(sample)}(?=\\s|$)`)),
  say: (found, text) => ({
    defect: WORDS.rendered.leak(found, what, text),
    consequence: WORDS.rendered.consequence,
    fix: WORDS.rendered.fix,
  }),
})

/** A raw translation key: three or more parts joined by dots, each starting with a letter. */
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

/**
 * The family, in the order it is looked for: the first member found in a piece of text is reported.
 * The one source for what this rule catches: rules.ts lists the samples, and the script must name them.
 * A member joins only if it is never a real value (TBD was left out: it can be a date not yet set).
 */
export const FAMILY: Leak[] = [
  tag('{{name}}', /\{\{\s*[\w.]+\s*\}\}/),
  tag('${name}', /\$\{\s*[\w.]+\s*\}/),
  tag('{name}', /\{[A-Za-z_][\w.]*\}/),
  tag('{0}', /\{\d+\}/),
  tag('%s', /(?<![\w%])%s(?![A-Za-z])/),
  tag('%d', /(?<![\w%])%d(?![A-Za-z])/),
  tag('%@', /(?<![\w%])%@(?![A-Za-z])/),
  filler('Lorem ipsum', /\b[Ll]orem ipsum\b/),
  filler('TODO', /\bTODO\b/),
  filler('FIXME', /\bFIXME\b/),
  {
    // "null" is a word in a sentence ("a null result"); it is a leak only when it is all there is.
    sample: 'null',
    find: (text) => (text === 'null' ? text : undefined),
    say: (found, text) => ({
      defect: WORDS.rendered.leak(found, 'value', text),
      consequence: WORDS.rendered.consequence,
      fix: WORDS.rendered.fix,
    }),
  },
  {
    sample: 'invite.toast.success',
    short: true,
    find: (text) => text.split(' ').find(isKey),
    say: (found) => ({
      defect: WORDS.rendered.key(found),
      consequence: WORDS.rendered.keyConsequence,
      fix: WORDS.rendered.keyFix,
    }),
  },
  word('undefined', 'value'),
  word('[object Object]', 'value'),
  word('NaN', 'number'),
  word('Invalid Date', 'date'),
]

/** Tags whose text is code shown on purpose, as on a page about code. */
const CODE = new Set(['code', 'pre', 'kbd', 'samp', 'var', 'textarea'])

/** A value sits in a short piece of text. A sentence that mentions these words is prose, and is left alone. */
const SHORT = 4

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
    const long = text.split(' ').length > SHORT
    for (const leak of FAMILY) {
      if (leak.short && long) continue
      const found = leak.find(text)
      if (found === undefined) continue
      findings.push(
        codeFinding({
          invariant: 'rendered-value',
          location: WORDS.where(WORDS.rendered.name(text), el, page),
          ...leak.say(found, text),
          key: keyFor(found, text),
        }),
      )
      break
    }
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
