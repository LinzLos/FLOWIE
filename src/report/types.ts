// The shape of a FLOWIE report as REPORT-CONTRACT.md defines it, plus the per-rule results the code checks add.
export type Severity = 'critical' | 'high' | 'medium' | 'low'
export type Kind = 'deterministic' | 'judgment'
export type Engine = 'code' | 'model'

export interface Finding {
  id: string
  invariant: string
  kind: Kind
  severity: Severity
  location: string
  defect: string
  consequence: string
  source?: string
  verified?: boolean
  fix?: string
  /** Which page the finding is on, when a run covered more than one. */
  page?: string
  /** Who found it, when one run used both. Absent: code if code ran that rule, otherwise the model. */
  by?: Engine
  /** What the finding is about, as the code checks saw it. Matches a finding between runs; never shown. */
  key?: string
}

export type RuleStatus = 'passed' | 'failed' | 'nothing-to-check' | 'not-checked'

/** One thing a rule looked at: which menu, tab strip or set of links, what it found, and where it is. */
export interface Checked {
  /** What was checked and the result, in one short line: '"Contents" menu: 5 links, 5 sections. Same order.' */
  what: string
  /** The items themselves, when listing them helps: "Getting started → Authentication → Endpoints". */
  detail?: string
  /** Where it is, words first: '"Contents" menu · line 17 of settings.html'. */
  where: string
}

export interface RuleResult {
  rule: string
  status: RuleStatus
  /** One line for a rule with nothing to list: "No text here names a list." */
  summary?: string
  /** Everything the rule checked. A passed rule shows these so a pass says what, where and why, as a problem does. */
  checked?: Checked[]
}

/** How a run compares with the one before it on the same target. Only findings code found are compared. */
export interface Since {
  /** When the earlier run happened. */
  previous: string
  /** Findings the earlier run had that this one does not. */
  fixed: Pick<Finding, 'invariant' | 'defect' | 'location' | 'page'>[]
  /** The ids of findings in this run that the earlier one did not have. */
  added: string[]
  /** How many findings both runs have, unchanged. */
  still: number
  /** The ids of findings both runs have that changed between warning and error, so the run's pass or fail may have changed with them. */
  changed?: string[]
  /** Present when the two runs were made by different versions of the tool, so a difference may come from the tool and not the page. */
  checker?: { from: string; to: string }
}

export interface Report {
  tool: string
  script_version: string
  contract_version: string
  target: string
  target_type?: string
  lens?: string
  timestamp: string
  invariant_failures?: number
  counts?: Record<Severity, number>
  findings: Finding[]
  contract?: string[]
  verified_clean?: string[]
  coverage?: string
  /** What ran: the code checks, the AI review, or both in one run. Absent on reports written before the code checks existed, which were all model runs. */
  engine?: Engine | 'both'
  /** The version of flowie-check that made the report. */
  tool_version?: string
  /** One entry per named rule, present when the code checks ran. */
  checks?: RuleResult[]
  /** Every page the run covered, when it covered more than one. */
  pages?: string[]
  /** Pages of a several-page run on which no rule had anything to look at. They are not clean pages. */
  unchecked?: string[]
  /** Sign-in pages, recognised by their form: FLOWIE read the sign-in page, not what is behind it. Written by code, contract 1.3. */
  sign_in?: string[]
  /** Present when an earlier run of the same target was found to compare with. */
  since?: Since
}
