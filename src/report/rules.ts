// The nine named rules, in the order the report lists them, with the words the report and the rules page use for each.
export interface Rule {
  name: string
  /** Heading for the rule's group when it has problems. */
  title: string
  /** The rule as a plain statement, used when it passed, had nothing to check or wasn't checked. */
  holds: string
  /** Narrower words for the part of the rule code checks, when code checks only part of it. */
  code?: { title: string; holds: string }
  /** One short problem the rule catches, for the rules page. */
  example: string
  /** When a problem code finds is a warning, not an error. Absent: every problem code finds is an error. */
  warning?: string
  /** What the rule does not catch, stated once, on the rules page. */
  limits?: string[]
}

export const RULES: Rule[] = [
  {
    name: 'label-parity',
    title: "Label doesn't match its destination",
    holds: 'Labels match their destinations',
    example: 'A tab says "Billing" and opens a section headed "Payments".',
    warning:
      'A label whose words all appear in its destination, with words added or dropped, is a warning: a tab "About" that opens "About us". Any other mismatch is an error.',
  },
  {
    name: 'count-parity',
    title: 'Menu entry has no destination',
    holds: 'Every menu entry has a destination',
    example: 'A menu has 8 entries and the page has 7 sections.',
    limits: ['A menu entry with no section is caught; a section with no menu entry is not.'],
  },
  {
    name: 'indexed-order',
    title: "Menu order doesn't match page order",
    holds: 'Menu order matches page order',
    example: 'The menu lists Profile, Billing, Team; the page shows Billing first.',
  },
  {
    name: 'control-has-effect',
    title: 'Control does nothing',
    holds: 'Every control does something',
    // Code can prove a link has nowhere to go. Whether a button or filter does anything takes a click.
    code: { title: 'Link has no working address', holds: 'Every link has a working address' },
    example:
      'A "Learn more" link whose address is "#", or a link to "#terms" on a page with no such section.',
    limits: [
      'Links to other pages are not followed. Use a link checker for those.',
      'Whether a button, filter or sort changes anything takes a click, so only the AI review checks it.',
    ],
  },
  {
    name: 'enumeration-order',
    title: 'Items out of the order the text names',
    holds: 'Items follow the order the text names',
    example: 'A heading says "Inflow vs. Outflow" above a chart that shows Outflow first.',
  },
  {
    name: 'operand-order',
    title: 'Calculation inputs out of order',
    holds: 'Calculation inputs read in order',
    example: 'A card shows Out, then In, beside "Net = In − Out".',
    limits: ['Code checks only a printed subtraction formula. Anything else needs the AI review.'],
  },
  {
    name: 'value-parity',
    title: 'Same number, different values',
    holds: 'The same number agrees everywhere it appears',
    example: 'A card reads −112 net while the banner above it reads +112 net today.',
  },
  {
    name: 'reversible-nav',
    title: 'No way back',
    holds: 'Every way in has a way back',
    example: 'A settings screen opens with no back, close or cancel.',
  },
  {
    name: 'single-affordance',
    title: 'One change, more than one control',
    holds: 'One change has one control',
    example: 'A Legible/Raw toggle and a "show proof" link switch the same view.',
  },
]

/** What the code checks do not catch on any rule, stated once, on the rules page. */
export const LIMITS: string[] = [
  "Order is read from the page's code, not from where CSS moves things on screen.",
  'A letter in its own tag (`<span>S</span>ettings`) reads as a separate word.',
  'An address that sends you to a sign-in page is checked as if it were the page.',
]

function ruleFor(name: string): Rule | undefined {
  return RULES.find((rule) => rule.name === name)
}

/** The rule's heading when it has problems. `byCode` picks the narrower words for what code checked. */
export const titleFor = (name: string, byCode: boolean) => {
  const rule = ruleFor(name)
  return (byCode ? rule?.code?.title : undefined) ?? rule?.title ?? name
}

/** The rule as a plain statement. `byCode` picks the narrower words for what code checked. */
export const holdsFor = (name: string, byCode: boolean) => {
  const rule = ruleFor(name)
  return (byCode ? rule?.code?.holds : undefined) ?? rule?.holds ?? name
}
