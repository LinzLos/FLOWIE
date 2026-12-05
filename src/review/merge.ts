// Takes what an AI agent answered, checks it against the report contract, and joins it with the code checks' report into the one report of the run. An answer that does not pass the checker is turned away whole, with the reasons.
import { conform } from '../report/conform.js'
import { findReport } from '../report/read.js'
import type { Finding, Report, Severity } from '../report/types.js'
import { CONTRACT_VERSION, scriptVersion, toolVersion } from '../report/versions.js'

export type Reviewed =
  { ok: true; report: Report; findings: Finding[] } | { ok: false; problems: string[] }

export interface Envelope {
  target: string
  targetType: string
  lens: string
  date: string
}

/** An answer bigger than this is turned away unread. A report is a few kilobytes; this leaves room for an agent that repeats the prompt. */
const ANSWER_LIMIT = 4 * 1024 * 1024

const RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 }
const worstFirst = <T extends { severity: string }>(list: T[]) =>
  [...list].sort((a, b) => (RANK[b.severity] ?? 0) - (RANK[a.severity] ?? 0))

/** A finding with its fields in the contract's order and nothing the contract does not define. */
function ordered(finding: Finding): Finding {
  const keys = [
    ...['id', 'invariant', 'kind', 'severity', 'location', 'defect', 'consequence'],
    ...['source', 'verified', 'fix', 'page', 'by', 'key'],
  ] as (keyof Finding)[]
  const entries = keys
    .filter((key) => finding[key] !== undefined)
    .map((key) => [key, finding[key]] as const)
  return Object.fromEntries(entries) as unknown as Finding
}

function counted(findings: Finding[]) {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const finding of findings) if (finding.severity in counts) counts[finding.severity] += 1
  return { invariant_failures: findings.length, counts }
}

/**
 * FLOWIE writes the parts of the report it knows for certain: what was reviewed, when, the totals,
 * and the order. Everything the agent wrote (each finding, the two lists, the coverage note) is
 * checked exactly as it came back.
 */
export function takeReview(
  answer: string,
  envelope: Envelope,
  code?: Report,
  earlier?: Finding[],
): Reviewed {
  if (answer.length > ANSWER_LIMIT)
    return {
      ok: false,
      problems: [`the answer is over ${ANSWER_LIMIT / 1024 / 1024} MB, so it was not read`],
    }
  const found = findReport(answer, true)
  if (!found)
    return {
      ok: false,
      problems: ['no FLOWIE report in the answer (one JSON object with "tool": "FLOWIE")'],
    }

  const written = found.findings
    .filter((item) => typeof item === 'object' && item !== null)
    // Only the code checks give a finding a key or say code found it. What an agent wrote there is dropped,
    // so an agent can never pass its finding off as one that decides pass or fail.
    .map((finding) => {
      const kept = { ...finding }
      delete kept.key
      delete kept.by
      return kept
    })
  // A finding written as a sentence is not a finding. Dropping it quietly would read as "nothing found".
  const notFindings = found.findings.length - written.length
  let fromModel = worstFirst(written)
  // A verify answers only about the findings it was asked about, and each keeps its name. The names
  // are put back before the answer is checked, so the report that is checked is the one that is kept.
  const asked = new Map((earlier ?? []).map((finding) => [finding.id, finding]))
  if (earlier)
    fromModel = fromModel.map((finding) => {
      const was = asked.get(finding.id)
      return was ? { ...finding, invariant: was.invariant, kind: was.kind } : finding
    })
  const head = {
    tool: 'FLOWIE',
    script_version: scriptVersion(),
    contract_version: CONTRACT_VERSION,
    target: envelope.target,
    target_type: envelope.targetType,
    lens: envelope.lens,
    timestamp: envelope.date,
  }
  const sections = {
    ...(found.contract === undefined ? {} : { contract: found.contract }),
    ...(found.verified_clean === undefined ? {} : { verified_clean: found.verified_clean }),
    ...(found.coverage === undefined ? {} : { coverage: found.coverage }),
  }
  const asAnswered: Report = {
    ...head,
    engine: 'model',
    tool_version: toolVersion(),
    ...counted(fromModel),
    findings: fromModel,
    ...sections,
  }
  const problems = conform(asAnswered).problems
  if (notFindings)
    problems.push(
      `${notFindings} of ${found.findings.length} findings ${notFindings === 1 ? 'is' : 'are'} not in the finding shape (each must be an object with the nine required fields)`,
    )

  if (earlier) {
    for (const finding of fromModel)
      if (!asked.has(finding.id)) problems.push(`${finding.id}: not one of the earlier findings`)
  } else {
    // Code findings are F1, F2…; review findings are R1, R2…, so an id says who found it.
    fromModel = fromModel.map((finding, index) => ({ ...finding, id: `R${index + 1}` }))
  }
  if (problems.length) return { ok: false, problems }

  if (!code) {
    const report = { ...asAnswered, findings: fromModel.map(ordered) }
    return { ok: true, report, findings: report.findings }
  }

  const mine = fromModel.map((finding) => ordered({ ...finding, by: 'model' }))
  const findings = worstFirst([
    ...code.findings.map((finding) => ordered({ ...finding, by: 'code' })),
    ...mine,
  ])
  const report: Report = {
    ...head,
    engine: 'both',
    tool_version: toolVersion(),
    ...counted(findings),
    findings,
    contract: found.contract,
    verified_clean: found.verified_clean,
    coverage: [code.coverage, found.coverage].filter(Boolean).join(' AI review: '),
    checks: code.checks,
    ...(code.pages ? { pages: code.pages } : {}),
    ...(code.unchecked ? { unchecked: code.unchecked } : {}),
    ...(code.sign_in ? { sign_in: code.sign_in } : {}),
  }
  // The two halves each passed, so this should never happen. If it does, the AI half is turned away
  // and the code checks' report stands, so a code failure is never hidden behind a tool error.
  const wrong = conform(report).problems
  if (wrong.length) return { ok: false, problems: wrong.map((problem) => `joined: ${problem}`) }
  return { ok: true, report, findings: mine }
}
