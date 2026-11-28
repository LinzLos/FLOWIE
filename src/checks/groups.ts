// Finds the menus and tab strips on a page whose entries point at a part of the same page. The rules compare each entry with what it points at.
import { descendants, type El, type Page } from '../page/read.js'

export interface Entry {
  /** The words on the link or tab. */
  label: string
  line: number
  /** The id the entry points at. */
  targetId: string
  /** The element with that id, when the page has one. */
  target?: El
}

export interface Group {
  kind: 'tabs' | 'menu'
  /** The group's own name, when the page gives it one: "Settings sections". */
  name?: string
  line: number
  entries: Entry[]
}

const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
const hasWord = (el: El, word: RegExp) => word.test(el.attrs.class ?? '')

const isGroup = (el: El) =>
  el.tag === 'nav' || el.attrs.role === 'tablist' || el.attrs.role === 'navigation'

/** The id an element points at inside this page: a "#billing" link, or a tab that names its panel. */
function targetIdOf(el: El): string | undefined {
  const href = el.attrs.href
  if (el.tag === 'a' && href && href.startsWith('#') && href.length > 1) {
    try {
      return decodeURIComponent(href.slice(1))
    } catch {
      return href.slice(1)
    }
  }
  if (el.attrs.role === 'tab' && el.attrs['aria-controls']) return el.attrs['aria-controls']
  return undefined
}

function nearestGroup(el: El): El | undefined {
  for (let up = el.parent; up; up = up.parent) if (isGroup(up)) return up
  return undefined
}

function nameOf(el: El, page: Page): string | undefined {
  if (el.attrs['aria-label']) return el.attrs['aria-label'].trim()
  const labelledBy = el.attrs['aria-labelledby']
  return (labelledBy && page.byId.get(labelledBy)?.text) || undefined
}

/** Every menu or tab strip with two or more entries that point inside the page, in file order. */
export function findGroups(page: Page): Group[] {
  const groups: Group[] = []
  for (const el of page.all.filter(isGroup)) {
    const members = descendants(el).filter(
      (inner) => targetIdOf(inner) !== undefined && nearestGroup(inner) === el,
    )
    if (members.length < 2) continue
    const tabs =
      el.attrs.role === 'tablist' ||
      hasWord(el, /\btabs?\b/i) ||
      members.some((member) => member.attrs.role === 'tab' || hasWord(member, /\btab\b/i))
    groups.push({
      kind: tabs ? 'tabs' : 'menu',
      name: nameOf(el, page),
      line: el.line,
      entries: members.map((member) => {
        const targetId = targetIdOf(member)!
        return {
          label: member.text || member.attrs['aria-label']?.trim() || '',
          line: member.line,
          targetId,
          target: page.byId.get(targetId),
        }
      }),
    })
  }
  return groups
}

/** The heading a reader sees on arriving at `target`: the target itself, its first heading, or its name. */
export function headingOf(target: El, page: Page): string | undefined {
  if (HEADINGS.has(target.tag)) return target.text || undefined
  const heading = descendants(target).find(
    (inner) => HEADINGS.has(inner.tag) || inner.attrs.role === 'heading',
  )
  if (heading?.text) return heading.text
  if (target.attrs['aria-label']) return target.attrs['aria-label'].trim()
  const labelledBy = target.attrs['aria-labelledby']
  const named = labelledBy ? page.byId.get(labelledBy) : undefined
  // A tab panel is often named by its own tab; that says nothing about what the panel shows.
  if (named && named.attrs.role !== 'tab') return named.text || undefined
  return undefined
}
