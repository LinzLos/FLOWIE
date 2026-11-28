// Every sentence the code checks write into a finding or a result, in one place, so the words can be edited without touching the checks.
import type { Page } from '../page/read.js'
import type { Entry, Group } from './groups.js'

const ENTRY = { tabs: 'tab', menu: 'link' } as const
const GROUP = { tabs: 'tabs', menu: 'menu' } as const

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
  /** Where something is, words first: '"Billing" tab · line 13 of settings.html'. */
  where: (what: string, line: number, page: Page) => `${what} · line ${line} of ${page.name}`,
  /** The labels in a group, as the detail line of a passed check. */
  labels: (group: Group) =>
    group.entries
      .map((entry) => entry.label)
      .filter(Boolean)
      .join(' · '),

  noGroups: 'No menu or tabs here point to a part of this page.',

  label: {
    defect: (group: Group, label: string, heading: string) =>
      `${capital(ENTRY[group.kind])} "${label}" opens "${heading}".`,
    consequence: (label: string, heading: string) =>
      `Users click "${label}" and land on "${heading}".`,
    fix: 'use one word for both.',
    noHeadings: 'No destination here has a heading to compare.',
    failed: (compared: number, wrong: number) =>
      `${count(compared, 'label')} compared with ${compared === 1 ? 'its heading' : 'their headings'}. ${wrong === 1 ? "1 doesn't match" : `${wrong} don't match`}.`,
    passed: (group: Group, compared: number) =>
      `${WORDS.groupName(group)}: ${WORDS.entries(group, compared)}, ${count(compared, 'heading')}. ${compared === 1 ? 'It matches' : 'All match'}.`,
  },

  count: {
    defect: (group: Group, entry: Entry) => `${WORDS.entryName(group, entry)} has no section.`,
    consequence: (group: Group) => `The ${ENTRY[group.kind]} goes nowhere.`,
    fix: (group: Group) => `add the section or remove the ${ENTRY[group.kind]}.`,
    failed: (entries: number, sections: number, missing: number) =>
      `${count(entries, 'entry', 'entries')}, ${count(sections, 'section')}. ${missing === 1 ? '1 entry has' : `${missing} entries have`} no section.`,
    passed: (group: Group, sections: number) =>
      `${WORDS.groupName(group)}: ${WORDS.entries(group, group.entries.length)}, ${count(sections, 'section')}. Every ${ENTRY[group.kind]} has one.`,
  },
}
