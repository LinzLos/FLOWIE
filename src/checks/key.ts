// A finding's identity between runs, made from what it is about and never from the sentence that describes it, so rewording a message cannot make an old finding look new.

/** Joins the facts a rule found (a tab's words, the section it opens) into one identity, with spacing tidied. */
export const keyFor = (...facts: string[]) =>
  facts.map((fact) => fact.replace(/\s+/g, ' ').trim()).join(' → ')
