// The part of control-has-effect code can prove without clicking: every link has somewhere to go.
import type { El } from '../page/read.js'
import { isRoute } from './groups.js'
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'

/** Signs that a script, not an address, makes the link work. Code cannot see what that script does, so these are left alone. */
const SCRIPTED =
  /^(on\w+|aria-controls|aria-expanded|aria-haspopup|data-(bs-)?(toggle|target|dismiss)|data-action|download)$/
const ROLES = new Set(['button', 'tab', 'menuitem', 'switch', 'checkbox', 'option'])

const scripted = (el: El) =>
  ROLES.has(el.attrs.role ?? '') || Object.keys(el.attrs).some((name) => SCRIPTED.test(name))

const labelOf = (el: El) =>
  el.text || el.attrs['aria-label']?.trim() || el.attrs.title?.trim() || ''

function decoded(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

export const controlHasEffect: Check = (page, groups) => {
  // A menu entry with no section is count-parity's finding; it is not reported twice.
  const inGroup = new Set(groups.flatMap((group) => group.entries.map((entry) => entry.el)))
  const named = new Set(page.all.map((el) => el.attrs.name).filter(Boolean))
  // An <a> with no address and no words is an old-style place marker, not a link.
  const links = page.all.filter(
    (el) => el.tag === 'a' && !scripted(el) && (el.attrs.href !== undefined || labelOf(el)),
  )

  const findings = []
  for (const el of links) {
    const href = el.attrs.href?.trim()
    const label = labelOf(el)
    // Fields in the order the report contract lists them.
    const finding = (defect: string, consequence: string, fix: string) => ({
      invariant: 'control-has-effect',
      kind: 'deterministic' as const,
      severity: 'medium' as const,
      location: WORDS.where(WORDS.links.name(label), el, page),
      defect,
      consequence,
      source: 'flowie',
      verified: true,
      fix,
      key: keyFor(label, href ?? ''),
    })
    if (href === undefined || href === '' || href === '#' || /^javascript:/i.test(href)) {
      findings.push(
        finding(
          WORDS.links.noAddress(label),
          WORDS.links.noAddressConsequence,
          WORDS.links.noAddressFix,
        ),
      )
      continue
    }
    if (!href.startsWith('#') || isRoute(href) || inGroup.has(el)) continue
    const id = decoded(href.slice(1))
    // "#top" scrolls to the top of any page, with or without something named "top".
    if (id.toLowerCase() === 'top' || page.byId.has(id) || named.has(id)) continue
    findings.push(
      finding(
        WORDS.links.noPlace(label, href),
        WORDS.links.noPlaceConsequence,
        WORDS.links.noPlaceFix,
      ),
    )
  }

  if (links.length === 0)
    return {
      findings,
      result: { rule: 'control-has-effect', status: 'nothing-to-check', summary: WORDS.links.none },
    }
  if (findings.length)
    return {
      findings,
      result: {
        rule: 'control-has-effect',
        status: 'failed',
        summary: WORDS.links.failed(links.length, findings.length),
      },
    }
  return {
    findings,
    result: {
      rule: 'control-has-effect',
      status: 'passed',
      checked: [{ what: WORDS.links.passed(links.length), where: WORDS.wholePage(page) }],
    },
  }
}
