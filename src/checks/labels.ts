// Finds the short pieces of text a page uses as labels (a legend entry, a column header, a caption on a number), and reads the number beside one. The two order rules compare these with a heading or a printed formula.
import { descendants, type El } from '../page/read.js'

const MAX_WORDS = 4
const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length

/** Lower-case, one space between words, no punctuation at the ends: how two labels are compared. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ')

/** Elements under `el` that hold a few words of their own and no smaller element holding words. */
export function labelsIn(el: El): El[] {
  return descendants(el).filter(
    (inner) =>
      inner.text !== '' &&
      wordCount(inner.text) <= MAX_WORDS &&
      inner.children.every((child) => child.text === ''),
  )
}

const NUMBER = /[+\-−–]?\d[\d,]*(?:\.\d+)?/g

function toNumber(text: string): number {
  return Number(text.replace(/[−–]/g, '-').replace(/,/g, ''))
}

/**
 * The one number shown with a label: the element right after it when that holds a number, otherwise
 * the only number in the label's own box. Undefined when there is none, or more than one to choose from.
 */
export function numberBeside(label: El): number | undefined {
  const siblings = label.parent?.children ?? []
  const next = siblings[siblings.indexOf(label) + 1]
  const nextNumbers = next?.text.match(NUMBER) ?? []
  if (nextNumbers.length === 1) return toNumber(nextNumbers[0]!)
  const rest = (label.parent?.text ?? '').replace(label.text, ' ')
  const numbers = rest.match(NUMBER) ?? []
  return numbers.length === 1 ? toNumber(numbers[0]!) : undefined
}

/** A number as a report shows it, with a real minus sign and a plus on positives: "−16", "+16". */
export const signed = (value: number) => (value < 0 ? `−${-value}` : `+${value}`)
