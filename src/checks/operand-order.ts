// operand-order as code, for the one case code can prove: the page prints its own formula ("Net flow = inflow − outflow") and shows the two inputs. They must appear in the order the formula uses them.
import type { El, Page } from '../page/read.js'
import { labelsIn, numberBeside, plain, signed } from './labels.js'
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'
import type { Checked } from '../report/types.js'

/** "result = first − second", with any of the three minus signs people type. Only subtraction: its order changes the answer. */
const FORMULA =
  /([\p{L}][\p{L} ]*?)\s*=\s*([\p{L}][\p{L} ]*?)\s*[-−–]\s*([\p{L}][\p{L} ]*?)(?=\s*(?:[.,;:!?)]|$))/u

/**
 * The formula found in some text, looking only near each "=". The pattern on its own takes far longer
 * as text grows: a page of 60,000 plain words took ten seconds, and longer pages minutes, which would
 * stall a build. Near each "=" it takes a moment, whatever the length of the page.
 */
const AROUND = 160
function formulaIn(text: string): RegExpExecArray | null {
  for (let at = text.indexOf('='); at !== -1; at = text.indexOf('=', at + 1)) {
    const match = FORMULA.exec(text.slice(Math.max(0, at - AROUND), at + AROUND))
    if (match) return match
  }
  return null
}

/** Decimals do not subtract exactly in a computer (0.3 − 0.1 is not quite 0.2), so numbers are compared and shown to six places. */
const rounded = (value: number) => Number(value.toFixed(6))
const sameNumber = (a: number, b: number) => rounded(a) === rounded(b)

interface Formula {
  el: El
  text: string
  result: string
  first: string
  second: string
}

/** Every printed formula, taken from the smallest element that holds it. */
function formulas(page: Page): Formula[] {
  const found: Formula[] = []
  for (const el of page.all) {
    const match = formulaIn(el.text)
    if (!match || el.children.some((child) => formulaIn(child.text))) continue
    found.push({
      el,
      text: match[0].trim(),
      result: plain(match[1]!),
      first: plain(match[2]!),
      second: plain(match[3]!),
    })
  }
  return found
}

/** The nearest box around the formula that shows both inputs as labels, with those labels. */
function inputsNear(formula: Formula): { first: El; second: El; box: El } | undefined {
  for (let box = formula.el.parent; box; box = box.parent) {
    const labels = labelsIn(box).filter((label) => label !== formula.el)
    const first = labels.find((label) => plain(label.text) === formula.first)
    const second = labels.find((label) => plain(label.text) === formula.second)
    if (first && second) return { first, second, box }
  }
  return undefined
}

export const operandOrder: Check = (page) => {
  const findings = []
  const checked: Checked[] = []
  for (const formula of formulas(page)) {
    const inputs = inputsNear(formula)
    if (!inputs) continue
    const where = WORDS.where(`Formula "${formula.text}"`, formula.el, page)
    const inOrder = page.all.indexOf(inputs.first) < page.all.indexOf(inputs.second)
    if (inOrder) {
      checked.push({
        what: WORDS.formula.passed(formula.text, inputs.first.text, inputs.second.text),
        where,
      })
      continue
    }

    // The proof, when the page shows all three numbers and they agree with the formula as written.
    const a = numberBeside(inputs.first)
    const b = numberBeside(inputs.second)
    const resultLabel = labelsIn(inputs.box).find(
      (label) => label !== formula.el && plain(label.text) === formula.result,
    )
    const printed = resultLabel ? numberBeside(resultLabel) : undefined
    const proof =
      a !== undefined && b !== undefined && printed !== undefined && sameNumber(a - b, printed)
        ? WORDS.formula.proof(signed(rounded(b - a)), signed(printed))
        : ''
    findings.push({
      invariant: 'operand-order',
      kind: 'deterministic' as const,
      severity: 'medium' as const,
      location: where,
      defect: WORDS.formula.defect(formula.text, inputs.second.text, inputs.first.text) + proof,
      consequence: WORDS.formula.consequence,
      source: 'flowie',
      verified: true,
      fix: WORDS.formula.fix,
      key: keyFor(formula.text),
    })
  }

  if (findings.length)
    return {
      findings,
      result: {
        rule: 'operand-order',
        status: 'failed',
        summary: WORDS.formula.failed(findings.length + checked.length, findings.length),
      },
    }
  if (checked.length === 0)
    return {
      findings,
      result: { rule: 'operand-order', status: 'nothing-to-check', summary: WORDS.formula.none },
    }
  return { findings, result: { rule: 'operand-order', status: 'passed', checked } }
}
