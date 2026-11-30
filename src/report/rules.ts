// The nine named rules, in the order the report lists them, with the words the report uses for each.
export interface Rule {
  name: string
  /** Heading for the rule's group when it has problems. */
  title: string
  /** The rule as a plain statement, used when it passed, had nothing to check or wasn't checked. */
  holds: string
  /** Narrower words for the part of the rule code checks, when code checks only part of it. */
  code?: { title: string; holds: string }
}

export const RULES: Rule[] = [
  {
    name: 'label-parity',
    title: "Label doesn't match its destination",
    holds: 'Labels match their destinations',
  },
  {
    name: 'count-parity',
    title: 'Menu entry has no destination',
    holds: 'Every menu entry has a destination',
  },
  {
    name: 'indexed-order',
    title: "Menu order doesn't match page order",
    holds: 'Menu order matches page order',
  },
  {
    name: 'control-has-effect',
    title: 'Control does nothing',
    holds: 'Every control does something',
    // Code can prove a link has nowhere to go. Whether a button or filter does anything takes a click.
    code: { title: 'Link has no working address', holds: 'Every link has a working address' },
  },
  {
    name: 'enumeration-order',
    title: 'Items out of the order the text names',
    holds: 'Items follow the order the text names',
  },
  {
    name: 'operand-order',
    title: 'Calculation inputs out of order',
    holds: 'Calculation inputs read in order',
  },
  {
    name: 'value-parity',
    title: 'Same number, different values',
    holds: 'The same number agrees everywhere it appears',
  },
  { name: 'reversible-nav', title: 'No way back', holds: 'Every way in has a way back' },
  {
    name: 'single-affordance',
    title: 'One change, more than one control',
    holds: 'One change has one control',
  },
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
