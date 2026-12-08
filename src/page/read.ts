// Turns HTML into a small tree the checks can walk: tags, attributes, text and the line each element starts on. run.ts reads it from files; browser.ts reads it from a live URL.
import { parse, type DefaultTreeAdapterTypes } from 'parse5'
import { withoutControls } from '../untrusted.js'

export interface El {
  tag: string
  attrs: Record<string, string>
  /** The line the element starts on, counted from 1. 0 when the parser added the element itself. */
  line: number
  parent?: El
  children: El[]
  /** The element's own text and its descendants' text, with runs of whitespace made one space. */
  text: string
  /**
   * A link's, tab's or heading's name as its label: its text without the parts marked aria-hidden="true"
   * (an icon font's "person"). Only there when it differs from `text`.
   */
  label?: string
}

export interface Page {
  /** A file read from disk, or a URL opened in a browser. Only a file has line numbers worth showing. */
  kind: 'file' | 'url'
  /** How locations name the page: "settings.html" for a file, "localhost:5173/settings" for a URL. */
  name: string
  /** Every element, in the order the file lists them. */
  all: El[]
  byId: Map<string, El>
  /** The HTML as it was read, kept so the AI review can be handed the same thing code checked. */
  html: string
  /** A page of a built site with no file of its own: the app's index.html was read, as a host serves it. */
  app?: boolean
  /** The first screen of a page read in a browser, as a PNG, for the report page. None for a file read from disk. */
  picture?: Buffer
}

type Node = DefaultTreeAdapterTypes.ChildNode
type Parent = DefaultTreeAdapterTypes.ParentNode

/** Runs of whitespace made one space, and no control characters a terminal would act on. */
const clean = (text: string) => withoutControls(text).replace(/\s+/g, ' ').trim()

/** The heading tags, from the top level down. */
export const HEADING_LEVELS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
export const HEADINGS = new Set(HEADING_LEVELS)

/**
 * Text a reader would never see is left out of an element's text. An icon's <title> and <desc> are read
 * aloud or shown on hover, never on the page; text an SVG draws (<text>, a chart's legend) is on the page and counts.
 */
const UNSEEN = new Set(['script', 'style', 'template', 'noscript', 'title', 'desc'])

/**
 * Tags that only style words. Text runs straight through them, so "Pric<em>ing</em>" reads "Pricing".
 * Every other element starts and ends a word, as a link, a list item or a box does on screen. A span is
 * left out on purpose: apps use spans as separate items far more often than to style part of a word.
 */
const STYLING = new Set([
  ...['em', 'strong', 'b', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup', 'code', 'kbd', 'var'],
  ...['abbr', 'cite', 'q', 'dfn', 'samp', 'wbr', 'bdi', 'bdo', 'ins', 'del', 'font', 'tt'],
])

/** An element with the hidden attribute: nobody sees it until a script shows it. */
const hidden = (node: Node) => 'attrs' in node && node.attrs.some((attr) => attr.name === 'hidden')

/** An element marked aria-hidden="true": shown, but not part of the name a screen reader reads, as an icon is. */
const ariaHidden = (node: Node) =>
  'attrs' in node &&
  node.attrs.some(
    (attr) => attr.name === 'aria-hidden' && attr.value.trim().toLowerCase() === 'true',
  )

/** Elements whose text is a label the rules compare: links, tabs and headings. */
const named = (node: DefaultTreeAdapterTypes.Element) =>
  node.tagName === 'a' ||
  HEADINGS.has(node.tagName) ||
  node.attrs.some((attr) => attr.name === 'role' && ['tab', 'heading'].includes(attr.value))

/**
 * The text a reader sees in `node`. A hidden part inside it ("Billing<span hidden> (new)</span>") is left
 * out. A hidden element keeps its own text, so a tab panel hidden until its tab is chosen still has a heading.
 * `asLabel` also leaves out the parts marked aria-hidden="true".
 */
function rawText(node: Node, asLabel = false): string {
  if (node.nodeName === '#text') return (node as DefaultTreeAdapterTypes.TextNode).value
  if (!('childNodes' in node) || UNSEEN.has(node.nodeName)) return ''
  const inner = node.childNodes
    .filter((child) => !hidden(child) && !(asLabel && ariaHidden(child)))
    .map((child) => rawText(child, asLabel))
    .join('')
  return STYLING.has(node.nodeName) ? inner : ` ${inner} `
}

/** Browsers stop nesting at a few hundred levels. A page deeper than this is refused, so it cannot crash the run. */
const DEPTH_LIMIT = 1000

/** How deep the elements of a parsed page go, counted without recursion so the count itself cannot overflow. */
function tooDeep(top: Parent): boolean {
  const stack: [Parent, number][] = [[top, 0]]
  while (stack.length) {
    const [node, depth] = stack.pop()!
    if (depth > DEPTH_LIMIT) return true
    for (const child of node.childNodes) if ('childNodes' in child) stack.push([child, depth + 1])
  }
  return false
}

export function parsePage(html: string, name: string, kind: Page['kind'] = 'file'): Page {
  const tree = parse(html, { sourceCodeLocationInfo: true })
  if (tooDeep(tree))
    throw new Error(
      `${name} nests elements more than ${DEPTH_LIMIT} deep, so FLOWIE cannot read it.`,
    )
  const all: El[] = []
  const byId = new Map<string, El>()

  const walk = (node: Parent, parent?: El) => {
    for (const child of node.childNodes) {
      if (!('tagName' in child)) continue
      const el: El = {
        tag: child.tagName,
        attrs: Object.fromEntries(
          child.attrs.map((attr) => [attr.name, withoutControls(attr.value)]),
        ),
        line: child.sourceCodeLocation?.startLine ?? 0,
        parent,
        children: [],
        text: clean(rawText(child)),
      }
      if (named(child)) {
        const label = clean(rawText(child, true))
        if (label !== el.text) el.label = label
      }
      parent?.children.push(el)
      all.push(el)
      // The first element with an id wins, as it does in a browser.
      const id = el.attrs.id
      if (id && !byId.has(id)) byId.set(id, el)
      walk(child, el)
    }
  }
  walk(tree)
  return { kind, name, all, byId, html }
}

/** Every element under `el`, in file order. */
export function descendants(el: El): El[] {
  return el.children.flatMap((child) => [child, ...descendants(child)])
}
