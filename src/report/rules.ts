// The ten named rules, in the order the report lists them, with the words the report and the rules page use for each.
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
  /** What code catches, each as text it flags. Tests hold both sides to it: code flags each, and the script names each. */
  catches?: string[]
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
    title: "Menu and sections don't match up",
    holds: 'Menu entries and sections match up',
    example:
      'A menu has 8 entries and the page has 7 sections, or a "Security" section sits between listed sections with no entry of its own.',
    warning:
      'A section that sits among the sections a menu lists, with no entry of its own, is a warning, since leaving one out is sometimes meant. An entry with no section is an error.',
    limits: [
      "A section before the menu's first or after its last is not checked, so a hero or a closing section is never flagged.",
      'A page that no other page links to is not caught yet.',
    ],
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
    warning:
      'A link for the page you are on (aria-current), such as the last step of a breadcrumb, with no address is a warning: the page works, but it should be plain text. Any other link with nowhere to go is an error.',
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
    name: 'rendered-value',
    catches: [
      'undefined',
      'NaN',
      '[object Object]',
      'Invalid Date',
      'null',
      '{{name}}',
      '${name}',
      '{name}',
      '{0}',
      '%s',
      '%d',
      '%@',
      'Lorem ipsum',
      'TODO',
      'FIXME',
      'TBD',
      'invite.toast.success',
    ],
    title: 'Code value shown instead of a real one',
    holds: 'Every value on screen is a real value',
    example:
      'A role reads "undefined", a card reads "NaN GB", a greeting reads "Welcome back, {{user.firstName}}."',
    limits: [
      'Only short text (up to four words) is checked for `undefined`, `NaN`, `Invalid Date` and `[object Object]`, and `null` only when it is all the text, so a sentence about code is left alone. Text inside `<code>` and `<pre>` is never checked.',
      'Template tags (`{{name}}`, `${name}`, `{name}`, `{0}`, `%s`, `%d`, `%@`) and placeholder copy (Lorem ipsum; `TODO`, `FIXME`, `TBD` in capitals) are caught in text of any length. A page that shows `TBD` on purpose (an event date not yet set) is flagged too.',
      'A raw translation key is caught when it has three or more parts joined by dots, each starting with a letter, and does not end in a file type or web domain: `invite.toast.success` is caught, a two-part key such as `common.save` is not.',
    ],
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
  'A sign-in page is recognised by its form, and only that page is read: a password field, a one-time-code field, or an email or username field with a heading or button that says sign in or log in, in English. A sign-in that is only a button ("Continue with Google"), or worded in another language, is checked as if it were the page.',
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
