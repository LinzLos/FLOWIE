// Finds the menus and tab strips on a page whose entries point at a part of the same page, whether the page marks them as menus or writes them as a plain list or row of links. The rules compare each entry with what it points at.
import { HEADINGS, descendants, type El, type Page } from '../page/read.js'

export interface Entry {
  /** The words on the link or tab. */
  label: string
  el: El
  /** The id the entry points at. */
  targetId: string
  /** The element with that id, when the page has one. */
  target?: El
  /** True when the entry goes to a place that is not a section: "#top", or an old-style <a name> marker. */
  place?: boolean
}

export interface Group {
  kind: 'tabs' | 'menu'
  /** The group's own name, when the page gives it one: "Settings sections". */
  name?: string
  el: El
  entries: Entry[]
}

const hasWord = (el: El, word: RegExp) => word.test(el.attrs.class ?? '')

/** A menu or tab strip the page marks as one. */
const isMarked = (el: El) =>
  el.tag === 'nav' || el.attrs.role === 'tablist' || el.attrs.role === 'navigation'

const LISTS = new Set(['ul', 'ol', 'menu'])
/** Elements that hold running text. Two links inside one of these are a sentence, not a menu. */
const PROSE = new Set([
  ...HEADINGS,
  ...['p', 'li', 'td', 'th', 'dd', 'dt', 'span', 'a', 'label', 'button', 'summary'],
  ...['figcaption', 'blockquote', 'caption'],
])

/** The words of a piece of text, to tell "only links" from "links inside a sentence". */
const wordsOf = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')

/**
 * True when a "#..." address is not the name of a part of this page: "#/settings" and "#!/x" are routes
 * in an app that routes by hash, and "#:~:text=" asks the browser to find some words.
 */
export const isRoute = (href: string) => /^#(\/|!|:~:)/.test(href)

/**
 * Where an in-page link points: the name after "#", decoded ("#caf%C3%A9" is "café"), or nothing when the
 * address is not a place on this page ("#" alone, an app route such as "#/settings", or another page).
 * Every rule reads a link this one way, so no two rules disagree about where it goes.
 */
export function inPageId(href: string | undefined): string | undefined {
  const address = href?.trim()
  if (!address?.startsWith('#') || address.length < 2 || isRoute(address)) return undefined
  try {
    return decodeURIComponent(address.slice(1))
  } catch {
    return address.slice(1)
  }
}

/**
 * A place a link can go that is not a section: "#top", which a browser scrolls to on any page, or an
 * old-style <a name="..."> marker, which a browser scrolls to as it does to an id.
 */
export const isPlace = (id: string, page: Page) =>
  id.toLowerCase() === 'top' || page.all.some((el) => el.tag === 'a' && el.attrs.name === id)

/** The id an element points at inside this page: a "#billing" link, or a tab that names its panel. */
function targetIdOf(el: El): string | undefined {
  const id = el.tag === 'a' ? inPageId(el.attrs.href) : undefined
  if (id !== undefined) return id
  if (el.attrs.role === 'tab' && el.attrs['aria-controls']) return el.attrs['aria-controls']
  return undefined
}

function nearestMarked(el: El): El | undefined {
  for (let up = el.parent; up; up = up.parent) if (isMarked(up)) return up
  return undefined
}

/**
 * The links that make `el` a menu or tab strip, or none. Three shapes count:
 * a group the page marks (nav, tab list); a plain list whose items are each one link and nothing
 * else; and a row of links with nothing between them but the links. A marked group owns every
 * link inside it, so a list or row inside one is not counted again.
 */
function membersOf(el: El): El[] {
  if (isMarked(el))
    return descendants(el).filter(
      (inner) => targetIdOf(inner) !== undefined && nearestMarked(inner) === el,
    )
  if (nearestMarked(el)) return []
  if (LISTS.has(el.tag))
    return el.children.flatMap((item) => {
      if (item.tag !== 'li') return []
      const link = descendants(item).find((inner) => targetIdOf(inner) !== undefined)
      return link && wordsOf(item.text) === wordsOf(link.text) ? [link] : []
    })
  if (PROSE.has(el.tag)) return []
  const links = el.children.filter((child) => targetIdOf(child) !== undefined)
  const onlyLinks = wordsOf(el.text) === wordsOf(links.map((link) => link.text).join(' '))
  return onlyLinks ? links : []
}

function nameOf(el: El, page: Page): string | undefined {
  if (el.attrs['aria-label']) return el.attrs['aria-label'].trim()
  const labelledBy = el.attrs['aria-labelledby']
  return (labelledBy && page.byId.get(labelledBy)?.text) || undefined
}

/** Every menu or tab strip with two or more entries that point inside the page, in file order. */
export function findGroups(page: Page): Group[] {
  const groups: Group[] = []
  for (const el of page.all) {
    const members = membersOf(el)
    if (members.length < 2) continue
    const tabs =
      el.attrs.role === 'tablist' ||
      hasWord(el, /\btabs?\b/i) ||
      members.some((member) => member.attrs.role === 'tab' || hasWord(member, /\btab\b/i))
    groups.push({
      kind: tabs ? 'tabs' : 'menu',
      name: nameOf(el, page),
      el,
      entries: members.map((member) => {
        const targetId = targetIdOf(member)!
        const target = page.byId.get(targetId)
        return {
          label: (member.label ?? member.text) || member.attrs['aria-label']?.trim() || '',
          el: member,
          targetId,
          target,
          ...(!target && isPlace(targetId, page) ? { place: true } : {}),
        }
      }),
    })
  }
  return groups
}

/** The heading a reader sees on arriving at `target`: the target itself, its first heading, or its name. */
export function headingOf(target: El, page: Page): string | undefined {
  // A heading's label: its text without an icon marked aria-hidden.
  if (HEADINGS.has(target.tag)) return (target.label ?? target.text) || undefined
  const heading = descendants(target).find(
    (inner) => HEADINGS.has(inner.tag) || inner.attrs.role === 'heading',
  )
  if (heading && (heading.label ?? heading.text)) return heading.label ?? heading.text
  if (target.attrs['aria-label']) return target.attrs['aria-label'].trim()
  const labelledBy = target.attrs['aria-labelledby']
  const named = labelledBy ? page.byId.get(labelledBy) : undefined
  // A tab panel is often named by its own tab; that says nothing about what the panel shows.
  if (named && named.attrs.role !== 'tab') return named.text || undefined
  return undefined
}
