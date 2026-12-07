// The part of control-has-effect code can prove without clicking: every link has somewhere to go.
import type { El } from '../page/read.js'
import { inPageId, isPlace } from './groups.js'
import type { Check } from './run.js'
import { keyFor } from './key.js'
import { WORDS } from './words.js'

/** Signs that a script, not an address, makes the link work. Code cannot see what that script does, so these are left alone. */
const SCRIPTED =
  /^(on\w+|aria-controls|aria-expanded|aria-haspopup|data-(bs-)?(toggle|target|dismiss)|data-action|download)$/
const ROLES = new Set(['button', 'tab', 'menuitem', 'switch', 'checkbox', 'option'])

const scripted = (el: El) =>
  ROLES.has(el.attrs.role ?? '') || Object.keys(el.attrs).some((name) => SCRIPTED.test(name))

/** A link marked as the page the reader is on (aria-current, any value but "false"). */
const current = (el: El) => {
  const value = el.attrs['aria-current']?.trim().toLowerCase()
  return value !== undefined && value !== 'false'
}

/** True inside a breadcrumb trail, as the page names it: its label or its class says "breadcrumb". */
function inBreadcrumb(el: El): boolean {
  for (let up = el.parent; up; up = up.parent)
    if (/breadcrumb/i.test(`${up.attrs['aria-label'] ?? ''} ${up.attrs.class ?? ''}`)) return true
  return false
}

const labelOf = (el: El) =>
  el.text || el.attrs['aria-label']?.trim() || el.attrs.title?.trim() || ''

export const controlHasEffect: Check = (page, groups) => {
  // A menu entry with no section is count-parity's finding; it is not reported twice.
  const inGroup = new Set(groups.flatMap((group) => group.entries.map((entry) => entry.el)))
  // An <a> with no address and no words is an old-style place marker, not a link.
  const links = page.all.filter(
    (el) => el.tag === 'a' && !scripted(el) && (el.attrs.href !== undefined || labelOf(el)),
  )

  const findings = []
  for (const el of links) {
    const href = el.attrs.href?.trim()
    const label = labelOf(el)
    // Fields in the order the report contract lists them.
    const finding = (
      defect: string,
      consequence: string,
      fix: string,
      severity: 'medium' | 'low' = 'medium',
    ) => ({
      invariant: 'control-has-effect',
      kind: 'deterministic' as const,
      severity,
      location: WORDS.where(WORDS.links.name(label), el, page),
      defect,
      consequence,
      source: 'flowie',
      verified: true,
      fix,
      key: keyFor(label, href ?? ''),
    })
    const nowhere = href === undefined || href === '' || href === '#'
    // The current page marked as such: a small slip, not a dead end, so a warning with its own words.
    if (nowhere && current(el)) {
      findings.push(
        finding(
          WORDS.links.currentPage(label, inBreadcrumb(el)),
          WORDS.links.currentPageConsequence,
          WORDS.links.currentPageFix,
          'low',
        ),
      )
      continue
    }
    if (nowhere || /^javascript:/i.test(href)) {
      findings.push(
        finding(
          WORDS.links.noAddress(label),
          WORDS.links.noAddressConsequence,
          WORDS.links.noAddressFix,
        ),
      )
      continue
    }
    const id = inPageId(href)
    if (id === undefined || inGroup.has(el)) continue
    if (page.byId.has(id) || isPlace(id, page)) continue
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
