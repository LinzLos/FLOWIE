// What a rule is and what it returns, and the one way a rule makes a finding: the fields every rule fills the same way are filled here, in the report contract's order.
import type { Page } from '../page/read.js'
import type { Finding, RuleResult, Severity } from '../report/types.js'
import type { Group } from './groups.js'

export interface Outcome {
  result: RuleResult
  findings: Omit<Finding, 'id'>[]
}

/** A rule as code: it reads one page, and the menus and tab strips found on it, and says what it found. */
export type Check = (page: Page, groups: Group[]) => Outcome

/** What a rule says about one problem. Everything else in a finding is the same for every rule. */
export interface Said {
  invariant: string
  /** Medium is an error; low is a warning, which fails the run only with --strict. */
  severity?: Extract<Severity, 'medium' | 'low'>
  location: string
  defect: string
  consequence: string
  fix: string
  /** What the finding is about, so it is the same finding in the next run however it is worded. */
  key: string
}

/** A finding code made: always deterministic and verified, from FLOWIE, in the contract's field order. */
export const codeFinding = ({
  invariant,
  severity = 'medium',
  location,
  defect,
  consequence,
  fix,
  key,
}: Said): Omit<Finding, 'id'> => ({
  invariant,
  kind: 'deterministic',
  severity,
  location,
  defect,
  consequence,
  source: 'flowie',
  verified: true,
  fix,
  key,
})
