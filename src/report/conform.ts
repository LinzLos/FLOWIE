// Checks a report against REPORT-CONTRACT.md (1.0 to 1.3): the envelope, each finding's fields, that a finding's kind follows from its name, worst-first order, the totals, and that each rule's status agrees with the findings. The one checker: the AI review's answer, the report page and `flowie-check validate` all use it.
import { readFileSync } from 'node:fs'
import { RULES } from './rules.js'

export interface Conformance {
  /** Breaks of the contract. Any one means the report does not conform. */
  problems: string[]
  /** Things the contract says elsewhere, such as field order. They do not fail a report. */
  warnings: string[]
}

const ENVELOPE = [
  ...['tool', 'script_version', 'contract_version', 'target', 'target_type'],
  ...['lens', 'timestamp', 'invariant_failures', 'counts'],
]
const BODY = ['findings', 'contract', 'verified_clean', 'coverage']
/** Where the optional 1.2 and 1.3 fields sit among the others. */
const ORDER = [
  ...ENVELOPE.slice(0, 7),
  ...['engine', 'tool_version'],
  ...ENVELOPE.slice(7),
  ...BODY,
  ...['checks', 'pages', 'unchecked', 'sign_in', 'since'],
]
const MODEL_SECTIONS = ['contract', 'verified_clean']
const FINDING = [
  ...['id', 'invariant', 'kind', 'severity', 'location', 'defect'],
  ...['consequence', 'source', 'verified'],
]
const FINDING_OPTIONAL = ['fix', 'page', 'by', 'key']
const ENGINES = new Set(['code', 'model', 'both'])
const STATUSES = new Set(['passed', 'failed', 'nothing-to-check', 'not-checked'])
const RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 }
const TARGET_TYPES = new Set(['folder', 'files', 'url', 'screenshot', 'prose', 'mcp'])
const LENSES = new Set(['all', 'navigator', 'friction', 'a11y'])
const SOURCES = new Set(['flowie', 'react', 'data', 'lint', 'browser'])
const ISO_8601 = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const show = (value: unknown) => JSON.stringify(value) ?? 'nothing'

function readText(path: string): string | undefined {
  try {
    return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
  } catch {
    return undefined
  }
}

/** Each script version's rule names, read once per run: history checks many saved runs of one version. */
const libraries = new Map<string, Set<string>>()

/** The rule names a script version defines, read from the script itself; the tool's own list if the script cannot be read. */
export function library(scriptVersion: unknown): Set<string> {
  const version = String(scriptVersion ?? '')
  const known = libraries.get(version)
  if (known) return known
  const names = readLibrary(version)
  libraries.set(version, names)
  return names
}

function readLibrary(version: string): Set<string> {
  const paths: string[] = []
  if (/^[0-9]+(\.[0-9]+)*$/.test(version))
    paths.push(`scripts/versions/v${version}/flowie_v${version}.xml`)
  try {
    const manifest = JSON.parse(readText('manifest.json') ?? '') as { script?: { xml?: string } }
    if (manifest.script?.xml) paths.push(manifest.script.xml)
  } catch {
    // No manifest: the tool's own list is used below.
  }
  for (const path of paths) {
    const names = [...(readText(path) ?? '').matchAll(/<invariant\s+name="([^"]+)"/g)]
    if (names.length) return new Set(names.map((match) => match[1]!))
  }
  return new Set(RULES.map((rule) => rule.name))
}

/** True when a version such as "1.2" is at least the wanted one. */
function atLeast(version: unknown, wanted: number[]): boolean {
  const parts = String(version).split('.').map(Number)
  if (parts.some((part) => !Number.isInteger(part))) return false
  for (let i = 0; i < Math.max(parts.length, wanted.length); i++) {
    if (parts[i] === undefined) return false
    if (wanted[i] === undefined) return true
    if (parts[i] !== wanted[i]) return parts[i]! > wanted[i]!
  }
  return true
}

const inOrder = (keys: string[], wanted: string[]) =>
  keys.filter((key) => wanted.includes(key)).join() ===
  wanted.filter((key) => keys.includes(key)).join()

export function conform(input: unknown): Conformance {
  const problems: string[] = []
  const warnings: string[] = []
  if (!isObject(input)) return { problems: ['the report is not a JSON object'], warnings }
  const report = input

  const newer = atLeast(report.contract_version, [1, 2])
  let engine = newer ? (report.engine ?? 'model') : 'model'
  if (newer && !ENGINES.has(String(engine))) {
    problems.push(`engine ${show(engine)} is not code, model or both`)
    engine = 'model'
  }
  for (const key of [...ENVELOPE, ...BODY]) {
    if (key in report) continue
    if (engine === 'code' && MODEL_SECTIONS.includes(key)) continue
    problems.push(`missing '${key}'`)
  }
  if (engine === 'code')
    for (const key of MODEL_SECTIONS)
      if (key in report)
        problems.push(`'${key}' is in a code-only report (a model writes that section)`)
  const known = newer ? ORDER : [...ENVELOPE, ...BODY]
  if (!inOrder(Object.keys(report), known))
    warnings.push("top-level fields are not in the contract's order")
  const extra = Object.keys(report).filter((key) => !known.includes(key))
  if (extra.length) warnings.push(`fields the contract does not define: ${extra.join(', ')}`)
  if (!TARGET_TYPES.has(String(report.target_type)))
    problems.push(`target_type ${show(report.target_type)} is not in the contract's list`)
  if (!LENSES.has(String(report.lens)))
    problems.push(`lens ${show(report.lens)} is not in the contract's list`)
  if (typeof report.timestamp !== 'string' || !ISO_8601.test(report.timestamp))
    problems.push(`timestamp ${show(report.timestamp)} is not ISO 8601`)
  problems.push(...codeFields(report))

  let findings: Json[] = []
  if (Array.isArray(report.findings)) {
    findings = report.findings.filter(isObject)
    if (findings.length < report.findings.length) problems.push('a finding is not an object')
  } else problems.push("'findings' is not a list")

  const strict = atLeast(report.contract_version, [1, 1])
  const names = library(report.script_version)
  const mismatches = strict ? problems : warnings
  const tally: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 }
  let previous = 4
  const seen = new Set<unknown>()
  for (const finding of findings) {
    const id = typeof finding.id === 'string' ? finding.id : '?'
    for (const key of FINDING) if (!(key in finding)) problems.push(`${id}: missing '${key}'`)
    if (seen.has(id)) problems.push(`${id}: id used twice`)
    seen.add(id)
    if (!inOrder(Object.keys(finding), [...FINDING, ...FINDING_OPTIONAL]))
      warnings.push(`${id}: fields are not in the contract's order`)
    const kind = finding.kind
    if (kind !== 'deterministic' && kind !== 'judgment')
      problems.push(`${id}: kind ${show(kind)} is neither deterministic nor judgment`)
    if (typeof finding.verified !== 'boolean')
      problems.push(`${id}: 'verified' is not true or false`)
    // Every other field is words. A number or a list where words belong is turned away here, so an
    // agent's answer can never break the code that shows it (and so never end a run code passed).
    for (const key of [...FINDING, ...FINDING_OPTIONAL])
      if (key !== 'verified' && key in finding && typeof finding[key] !== 'string')
        problems.push(`${id}: '${key}' is not text`)
    if ('source' in finding && !SOURCES.has(String(finding.source)))
      warnings.push(`${id}: source ${show(finding.source)} is not in the contract's list`)
    // Only code decides pass or fail, so a report no code ran in cannot claim a finding came from code.
    if (engine === 'model' && finding.by === 'code')
      problems.push(`${id}: 'by' is code, but no code checks ran in this report`)

    const name = String(finding.invariant ?? '')
    const heuristic = name.startsWith('heuristic:')
    const candidate = name.startsWith('candidate:')
    if (heuristic && kind === 'deterministic')
      mismatches.push(`${id}: ${name} is marked deterministic (heuristics are judgment)`)
    else if (candidate && kind === 'deterministic')
      mismatches.push(`${id}: ${name} is marked deterministic (candidates are judgment)`)
    else if (!heuristic && !candidate && !names.has(name)) {
      if (strict)
        problems.push(
          `${id}: ${show(name)} is not a named rule (use candidate:${name} or heuristic:<name>)`,
        )
      else if (kind === 'deterministic')
        warnings.push(`${id}: ${show(name)} is marked deterministic but is not a named rule`)
      else warnings.push(`${id}: rule ${show(name)} is marked judgment (rules are deterministic)`)
    } else if (!heuristic && !candidate && kind === 'judgment')
      mismatches.push(`${id}: rule ${show(name)} is marked judgment (rules are deterministic)`)

    const rank = RANK[String(finding.severity)]
    if (rank === undefined) {
      problems.push(`${id}: severity ${show(finding.severity)} is not on the scale`)
      continue
    }
    tally[String(finding.severity)]! += 1
    if (rank > previous)
      problems.push(
        `${id}: ${String(finding.severity)} listed after a lower severity (not worst-first)`,
      )
    previous = rank
  }

  if (engine === 'code' || engine === 'both')
    problems.push(...rulesAgree(report, findings, String(engine), names))

  if (report.invariant_failures !== findings.length)
    problems.push(
      `invariant_failures is ${show(report.invariant_failures)} but there are ${findings.length} findings`,
    )
  const counts = isObject(report.counts) ? report.counts : {}
  const sameCounts =
    Object.keys(counts).length === 4 &&
    Object.keys(tally).every((key) => counts[key] === tally[key])
  if (!sameCounts)
    problems.push(`counts ${show(report.counts)} do not match the findings ${show(tally)}`)
  for (const key of MODEL_SECTIONS) {
    const section = report[key]
    if (key in report && (!Array.isArray(section) || section.length === 0))
      problems.push(`'${key}' is empty`)
    else if (Array.isArray(section) && !section.every((line) => typeof line === 'string'))
      problems.push(`'${key}' holds a line that is not text`)
  }
  const note: unknown = report.coverage
  if ('coverage' in report && typeof note !== 'string') problems.push('coverage note is not text')
  else if ('coverage' in report && !String(note ?? '').trim())
    problems.push('coverage note is empty')
  return { problems, warnings }
}

const isText = (value: unknown): value is string => typeof value === 'string'
const isTextList = (value: unknown) => Array.isArray(value) && value.every(isText)

/**
 * The shape of the fields code writes (contracts 1.2 and 1.3). A saved run that someone edited, or that
 * was damaged, is turned away here, so it is never read back as a run and cannot end a later one.
 */
function codeFields(report: Json): string[] {
  const problems: string[] = []
  for (const key of ['pages', 'unchecked', 'sign_in'])
    if (key in report && !isTextList(report[key]))
      problems.push(`${key} ${show(report[key])} is not a list of pages`)
  for (const entry of Array.isArray(report.checks) ? report.checks : []) {
    if (!isObject(entry)) continue
    if ('summary' in entry && !isText(entry.summary))
      problems.push(`checks: ${show(entry.rule)} has a summary that is not text`)
    const items = entry.checked
    const fine = (item: unknown) =>
      isObject(item) &&
      isText(item.what) &&
      isText(item.where) &&
      (!('detail' in item) || isText(item.detail))
    if ('checked' in entry && !(Array.isArray(items) && items.every(fine)))
      problems.push(`checks: ${show(entry.rule)} has a 'checked' list that is not what and where`)
  }
  if ('since' in report) {
    const since = report.since
    const fixed = (item: unknown) =>
      isObject(item) &&
      isText(item.invariant) &&
      isText(item.defect) &&
      isText(item.location) &&
      (!('page' in item) || isText(item.page))
    const fine =
      isObject(since) &&
      isText(since.previous) &&
      Array.isArray(since.fixed) &&
      since.fixed.every(fixed) &&
      isTextList(since.added) &&
      typeof since.still === 'number' &&
      (!('changed' in since) || isTextList(since.changed)) &&
      (!('checker' in since) ||
        (isObject(since.checker) && isText(since.checker.from) && isText(since.checker.to)))
    if (!fine) problems.push("'since' does not have the contract's shape")
  }
  return problems
}

/** Contract 1.2, section 5a: each rule's status has to agree with the findings code found. */
function rulesAgree(report: Json, findings: Json[], engine: string, names: Set<string>): string[] {
  const problems: string[] = []
  const checks = report.checks
  if (!Array.isArray(checks) || checks.length === 0)
    return ["'checks' is missing or empty, and the code checks ran"]
  const status = new Map<string, unknown>()
  for (const entry of checks) {
    const rule = isObject(entry) && typeof entry.rule === 'string' ? entry.rule : ''
    if (!rule || !isObject(entry)) {
      problems.push("a 'checks' entry has no rule")
      continue
    }
    if (!names.has(rule)) problems.push(`checks: ${show(rule)} is not a named rule`)
    if (status.has(rule)) problems.push(`checks: ${rule} is listed twice`)
    if (!STATUSES.has(String(entry.status)))
      problems.push(`checks: ${rule} has status ${show(entry.status)}`)
    status.set(rule, entry.status)
  }

  const byCode = new Map<string, number>()
  for (const finding of findings) {
    const id = typeof finding.id === 'string' ? finding.id : '?'
    const name = String(finding.invariant ?? '')
    const ran = ['passed', 'failed', 'nothing-to-check'].includes(String(status.get(name)))
    const who = finding.by || (ran && finding.kind === 'deterministic' ? 'code' : 'model')
    if (who !== 'code' && who !== 'model')
      problems.push(`${id}: 'by' is ${show(who)}, not code or model`)
    if (engine === 'code' && (who !== 'code' || !ran))
      problems.push(`${id}: ${name} is in a code-only report but code did not run that rule`)
    if (who === 'code') byCode.set(name, (byCode.get(name) ?? 0) + 1)
  }
  for (const [rule, state] of status) {
    const count = byCode.get(rule) ?? 0
    if (state === 'failed' && count === 0)
      problems.push(`checks: ${rule} is failed but has no finding`)
    if (state !== 'failed' && STATUSES.has(String(state)) && count)
      problems.push(
        `checks: ${rule} is ${String(state)} but code reported ${count} finding(s) for it`,
      )
  }
  return problems
}
