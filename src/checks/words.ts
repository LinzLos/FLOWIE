// Every sentence the code checks write into a finding or a result, in one place, so the words can be edited without touching the checks.
import type { El, Page } from '../page/read.js'
import type { Entry, Group } from './groups.js'

const ENTRY = { tabs: 'tab', menu: 'link' } as const
const GROUP = { tabs: 'tabs', menu: 'menu' } as const

/** A short selector for one element: its tag, then its id or first class, then its address if it is a link. */
function selector(el: El): string {
  const first = (el.attrs.class ?? '').split(/\s+/).find(Boolean)
  const base = el.attrs.id ? `${el.tag}#${el.attrs.id}` : first ? `${el.tag}.${first}` : el.tag
  return el.tag === 'a' && el.attrs.href !== undefined ? `${base}[href="${el.attrs.href}"]` : base
}

/** The element's selector, led by the menu, list or tab strip it sits in when it has one. */
function path(el: El): string {
  for (let up = el.parent; up; up = up.parent)
    if (
      ['nav', 'ul', 'ol', 'menu'].includes(up.tag) ||
      up.attrs.role === 'tablist' ||
      up.attrs.role === 'navigation'
    )
      return `${selector(up)} ${selector(el)}`
  return selector(el)
}

const ORDINALS = ['th', 'st', 'nd', 'rd']
/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
const ordinal = (n: number) =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (ORDINALS[n % 10] ?? 'th')}`

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const WORDS = {
  /** "tab" or "link". */
  entry: (group: Group) => ENTRY[group.kind],
  entries: (group: Group, n: number) => count(n, ENTRY[group.kind]),
  /** '"Billing" tab', or 'Tab' when the entry has no words on it. */
  entryName: (group: Group, entry: Entry) =>
    entry.label ? `"${entry.label}" ${ENTRY[group.kind]}` : capital(ENTRY[group.kind]),
  /** '"Settings sections" tabs', or 'Tabs' when the page gives the group no name. */
  groupName: (group: Group) =>
    group.name ? `"${group.name}" ${GROUP[group.kind]}` : capital(GROUP[group.kind]),
  /**
   * Where something is, words first. A file gives the line: '"Billing" tab · line 13 of settings.html'.
   * A live page has no source lines, so it gives a selector: '"Billing" tab · nav.tabs a.tab[href="#payments"]'.
   */
  where: (what: string, el: El, page: Page) =>
    page.kind === 'file' ? `${what} · line ${el.line} of ${page.name}` : `${what} · ${path(el)}`,
  wholePage: (page: Page) => `Whole page · ${page.name}`,
  /** The labels in a group in menu order, as the detail line of an order check. */
  inOrder: (labels: string[]) => labels.join(' → '),
  /** The labels in a group, as the detail line of a passed check. */
  labels: (group: Group) =>
    group.entries
      .map((entry) => entry.label)
      .filter(Boolean)
      .join(' · '),

  noGroups: 'No menu or tabs here point to a part of this page.',

  /** What the run read, with counts, so a reader can see at a glance whether the page was really seen. */
  read: (page: Page, groups: number, links: number, headings: number) =>
    `Read 1 ${page.kind === 'file' ? 'file' : 'page in a browser'}: ${page.name}. Found ${count(groups, 'menu or tab strip', 'menus or tab strips')}, ${count(links, 'link')} and ${count(headings, 'heading')}.`,
  readMany: (page: Page, pages: number, groups: number, links: number, headings: number) =>
    `Read ${pages} ${page.kind === 'file' ? 'files' : 'pages in a browser'}. Found ${count(groups, 'menu or tab strip', 'menus or tab strips')}, ${count(links, 'link')} and ${count(headings, 'heading')}.`,
  nothingOn: (names: string[]) => `Nothing to check on: ${names.join(', ')}.`,
  nothingOnAny: 'Nothing on these pages for this rule to check.',
  noSuchPage: (folder: string, routes: string[]) =>
    `Nothing in ${folder}/ answers ${routes.join(', ')}, so nothing was checked. Name each page as the end of its address on the built site.`,
  servedByApp: (names: string[]) =>
    `${names.join(', ')} ${names.length === 1 ? 'has' : 'have'} no file of ${names.length === 1 ? 'its' : 'their'} own, so the app's index.html was read, as a host serves a single-page app. If ${names.length === 1 ? 'it is a separate page' : 'they are separate pages'}, check the name.`,
  signIn: (signIn: number, pages: number) =>
    pages === 1
      ? 'This is a sign-in page, so FLOWIE read the sign-in page only, not what is behind it.'
      : `${signIn} of ${pages} pages are sign-in pages: FLOWIE read those sign-in pages only, not what is behind them.`,
  failedOn: (failed: number, pages: number) => `Problems on ${failed} of ${pages} pages.`,
  builtByScriptMany: (files: number) =>
    files === 1
      ? '1 file has no content of its own: a script builds its page. Give FLOWIE the built folder, or the URL of the running site.'
      : `${files} files have no content of their own: a script builds their pages. Give FLOWIE the built folder, or the URLs of the running site.`,
  builtByScript:
    'The file has no content of its own: a script builds the page. Give FLOWIE the built folder, or the URL of the running site.',

  label: {
    defect: (group: Group, label: string, heading: string) =>
      `${capital(ENTRY[group.kind])} "${label}" opens "${heading}".`,
    consequence: (label: string, heading: string) =>
      `Users click "${label}" and land on "${heading}".`,
    fix: 'use one word for both.',
    partial: (group: Group, label: string, heading: string, extra: string[]) =>
      `${capital(ENTRY[group.kind])} "${label}" opens "${heading}", which ${label.length < heading.length ? 'adds' : 'drops'} ${extra.map((word) => `"${word}"`).join(' and ')}.`,
    partialConsequence: (label: string, heading: string) =>
      `Users click "${label}" and land on "${heading}": close, but not the same words.`,
    partialFix: (group: Group) =>
      `make the ${ENTRY[group.kind]} and the heading say the same thing.`,
    noHeadings: 'No destination here has a heading to compare.',
    failed: (compared: number, wrong: number) =>
      `${count(compared, 'label')} compared with ${compared === 1 ? 'its heading' : 'their headings'}. ${wrong === 1 ? "1 doesn't match" : `${wrong} don't match`}.`,
    passed: (group: Group, compared: number) =>
      `${WORDS.groupName(group)}: ${WORDS.entries(group, compared)}, ${count(compared, 'heading')}. ${compared === 1 ? 'It matches' : 'All match'}.`,
  },

  order: {
    defect: (group: Group, label: string, inMenu: number, onPage: number) =>
      `"${label}" is ${ordinal(inMenu)} in the ${GROUP[group.kind]} and ${ordinal(onPage)} on the page.`,
    consequence: (group: Group) =>
      `The ${GROUP[group.kind]} and the page list the same sections in a different order.`,
    fix: (group: Group) => `put the ${GROUP[group.kind]} and the page in the same order.`,
    tooFew: 'No menu or tabs here have two sections to put in order.',
    failed: (entries: number, moved: number) =>
      `${count(entries, 'entry', 'entries')} compared with page order. ${moved === 1 ? '1 is' : `${moved} are`} out of order.`,
    passed: (group: Group, sections: number) =>
      `${WORDS.groupName(group)}: ${WORDS.entries(group, sections)}, ${count(sections, 'section')}. Same order.`,
  },

  listed: {
    defect: (heading: string, shown: string[]) => `"${heading}" shows them as ${shown.join(', ')}.`,
    consequence: 'Readers follow the heading, then have to re-map it against what is below it.',
    fix: 'reorder the items, or reword the heading.',
    none: 'No heading here names two or more things that appear below it.',
    failed: (headings: number, wrong: number) =>
      `${count(headings, 'heading')} that ${headings === 1 ? 'names' : 'name'} a list. ${wrong === 1 ? '1 is' : `${wrong} are`} out of order.`,
    passed: (heading: string) => `"${heading}": shown in the order it names.`,
  },

  formula: {
    defect: (formula: string, shownFirst: string, shownSecond: string) =>
      `"${formula}", but ${shownFirst} is shown before ${shownSecond}.`,
    proof: (asShown: string, printed: string) =>
      ` Read in that order it gives ${asShown}, not the ${printed} shown.`,
    consequence: 'Read left to right, the numbers give the wrong sign.',
    fix: 'show the inputs in the order the formula uses them.',
    none: 'No formula is printed here beside its inputs.',
    failed: (formulas: number, wrong: number) =>
      `${count(formulas, 'printed formula', 'printed formulas')}. ${wrong === 1 ? '1 has' : `${wrong} have`} its inputs out of order.`,
    passed: (formula: string, first: string, second: string) =>
      `"${formula}": ${first} is shown before ${second}.`,
  },

  rendered: {
    name: (text: string) => `"${text.length > 40 ? `${text.slice(0, 40)}…` : text}"`,
    template: (tag: string) => `An unfilled template tag reached the screen: ${tag}.`,
    key: (key: string) => `A raw translation key reached the screen: ${key}.`,
    keyConsequence: 'The reader sees the name of the words, not the words.',
    keyFix: 'add the missing translation, or fix the key the screen asks for.',
    placeholder: (text: string) => `Placeholder text reached the screen: ${text}.`,
    placeholderConsequence: 'The reader sees filler meant for the team, not the words.',
    placeholderFix: 'write the real words, or remove the line.',
    leak: (word: string, what: string, text: string) =>
      `"${word}" is shown where a ${what} belongs${text === word ? '' : `: "${text}"`}.`,
    consequence: "The reader sees the code's word for a missing value, not the value.",
    fix: 'find why the value never arrived, then show the value, or say plainly that there is none.',
    none: 'No text here.',
    failed: (pieces: number, leaks: number) =>
      `${pieces} ${pieces === 1 ? 'piece' : 'pieces'} of text. ${leaks === 1 ? '1 shows' : `${leaks} show`} a code value instead of a real one.`,
    passed: (pieces: number) =>
      `${pieces} ${pieces === 1 ? 'piece' : 'pieces'} of text. Each shows a real value, never a code value.`,
  },
  links: {
    name: (label: string) => (label ? `"${label}" link` : 'Link'),
    noAddress: (label: string) => `${WORDS.links.name(label)} has no address.`,
    noAddressConsequence:
      'Even when a script handles the click, it has no address to open in a new tab, copy or share.',
    noAddressFix:
      'if it takes the reader somewhere, give it that address; if it does something on the page, make it a button (the anchor-is-valid lint rule).',
    // A breadcrumb or menu item for the page you are on, written as a link with no address.
    currentPage: (label: string, breadcrumb: boolean) =>
      `${breadcrumb ? `Breadcrumb "${label}"` : WORDS.links.name(label)} marks the current page, but is a link with no address.`,
    currentPageConsequence:
      'The page works, but a screen reader announces it as a link, and it does nothing when chosen.',
    currentPageFix:
      'show the current page as plain text (a span with aria-current="page"), not a link.',
    noPlace: (label: string, href: string) =>
      `${WORDS.links.name(label)} points to "${href}", which is not on this page.`,
    noPlaceConsequence: 'Clicking it goes nowhere.',
    noPlaceFix: 'add the section or fix the address.',
    none: 'No links here.',
    failed: (links: number, broken: number) =>
      `${count(links, 'link')}. ${broken === 1 ? '1 has' : `${broken} have`} no destination.`,
    passed: (links: number) =>
      `${count(links, 'link')}. ${links === 1 ? 'It has' : 'Each has'} an address.`,
  },

  count: {
    defect: (group: Group, entry: Entry) => `${WORDS.entryName(group, entry)} has no section.`,
    consequence: (group: Group) => `The ${ENTRY[group.kind]} goes nowhere.`,
    fix: (group: Group) => `add the section or remove the ${ENTRY[group.kind]}.`,
    failed: (entries: number, sections: number, missing: number, unlisted: number) =>
      [
        `${count(entries, 'entry', 'entries')}, ${count(sections, 'section')}.`,
        missing ? `${missing === 1 ? '1 entry has' : `${missing} entries have`} no section.` : '',
        unlisted
          ? `${unlisted === 1 ? '1 section has' : `${unlisted} sections have`} no entry.`
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    /** A section that sits among the ones a menu lists, with no entry of its own. */
    unlisted: (group: Group, heading: string, listed: number) =>
      `Section "${heading}" has no ${ENTRY[group.kind]} in ${group.name ? `the "${group.name}" ${GROUP[group.kind]}` : `the ${GROUP[group.kind]}`}, though the ${count(listed, 'section')} around it do.`,
    unlistedConsequence: (group: Group) =>
      `Someone finding their way by the ${GROUP[group.kind]} never learns it is there.`,
    unlistedFix: (group: Group) =>
      `add a ${ENTRY[group.kind]} for it, or move it out from among the sections the ${GROUP[group.kind]} lists.`,
    sectionName: (heading: string) => `"${heading}" section`,
    passed: (group: Group, sections: number) =>
      `${WORDS.groupName(group)}: ${WORDS.entries(group, group.entries.length)}, ${count(sections, 'section')}. Every ${ENTRY[group.kind]} has one.`,
  },
}
