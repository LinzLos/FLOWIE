#!/usr/bin/env node
// The flowie-check command: run the code checks on an HTML file or a live URL, or turn a saved FLOWIE report into the report page.
import { readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { checkLoaded, loadBuilt, loadFiles, loadUrls, type Loaded } from './checks/run.js'
import { writeSafely } from './files.js'
import { compare, previousReview, previousRun, saveRun } from './history.js'
import { WORDS } from './checks/words.js'
import { COPY } from './report/copy.js'
import { conform } from './report/conform.js'
import { allReports, readReport } from './report/read.js'
import { renderReport, type Picture } from './report/render.js'
import { toolVersion } from './report/versions.js'
import type { Finding, Report } from './report/types.js'
import { foundBy, isWarning, nothingChecked } from './report/verdict.js'
import { askAgent, lastLines } from './review/agent.js'
import { insideAgent } from './review/inside-agent.js'
import { inWords } from './mistakes.js'
import { takeReview } from './review/merge.js'
import {
  EMBED_LIMIT,
  MAP_HEADINGS,
  buildPrompt,
  type Ask,
  type Content,
  type Mode,
} from './review/prompt.js'
import { BUILT_FOLDERS, builtHere, classify, tidy, type Target } from './target.js'
import { noAiNote, terminalSummary, waitingScreen } from './terminal.js'
import { withoutControls } from './untrusted.js'

const USAGE = `Usage:
  flowie-check <file.html or URL>... [--out <folder>] [--allow-empty] [--strict]
  flowie-check [built-folder] [/page ...]
  flowie-check <target>... --review [--lens navigator|friction|a11y]
  flowie-check verify [target]...
  flowie-check map [target]...
  flowie-check report <saved-report> [--out <file>]
  flowie-check validate <saved-report>...
  flowie-check --version

Code checks (the first form). Checks one or more pages with code: HTML
files, or live URLs opened in a browser already on this machine (nothing is
clicked). A built site's folder (dist/, build/) works too: FLOWIE serves it
itself for the run, on this machine only and with the browser kept off the
internet, so no server needs starting. Name the pages to check after it:
dist/ /settings. With nothing named, it checks the home page of the built
site in dist/, build/ or out/ (if there is more than one, it asks which),
and so do --review, verify and map. Several pages give one report with a row
for each. No model is used, and the same page gives the same findings every
time. It writes report.json and report.html to .flowie/ (or the folder --out
names), keeps the last 50 runs of each page under runs/ there, and says what
changed since the last run.

AI review (only when you ask). --review adds a review by your own AI agent to
the same report, in its own section. An agent can also read what code cannot:
a screenshot, a folder, a written description. Its findings can change between
runs, so they never change the exit code. Its answer is checked against the
report contract by code before it is shown.

  verify   asks the agent one thing: are the findings of the last review fixed?
  map      asks the agent for the shape only: screens, routes, ways in and out,
           dead ends. Saved as map.md.

FLOWIE has no AI of its own. It asks one you already use in your terminal:
any command that reads a prompt and prints an answer. Name it for one run
with --agent '<command>', or for every run:
  export FLOWIE_AGENT='<command>'
Use the AI tool's read-only mode. Commands for common AI tools:
  github.com/LinzLos/FLOWIE#add-your-ai-agents-review
The prompt goes to the command's input. If it wants a file instead, write
{prompt} in the command where the file's path should go.
With no AI named, the prompt is saved for you to paste into any AI chat;
save what it answers to a file and hand it back with --answer <file>.

report turns a saved FLOWIE report (JSON, or JSON inside a Markdown file)
into a page you can open in a browser. validate checks saved reports against
the report contract and exits 1 if any breaks it, 2 if a file holds no report.

Problems are errors or warnings. An error fails the run. A warning (a label
that is close to its heading but not the same, for example) is listed and
tracked until fixed but does not fail the run; --strict makes warnings fail.

Exit codes:
  0  every check passed (warnings are allowed unless --strict)
  1  a check failed
  2  nothing was checked: the page could not be read, had nothing the checks
     apply to (pass --allow-empty if that is expected), or the command was wrong`

/** A command to show the person, leaving out the target when they named none. */
const command = (verb: string, target: string) =>
  ['npx flowie-check', verb, target].filter(Boolean).join(' ')

/** A word as a shell reads it: one with a space or a shell character in it is quoted. */
const shellWord = (word: string) =>
  /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`

/**
 * The flags a suggested command keeps, so it works when copied: the output folder (verify finds the
 * earlier review there), and the lens of a review.
 */
const carried = (args: Args, lens: boolean) => {
  const out = args.values.get('--out')
  const chosen = args.values.get('--lens')
  return [
    ...(out ? ['--out', shellWord(out)] : []),
    ...(lens && chosen ? ['--lens', shellWord(chosen)] : []),
  ].join(' ')
}
const withFlags = (...parts: string[]) => parts.filter(Boolean).join(' ')

/** Exit code for "FLOWIE did not check anything", kept apart from 1, "a check failed". */
const NOT_CHECKED = 2

/** The options, read by Node's own parser. Anything else is a mistake worth stopping for. */
const OPTIONS = {
  out: { type: 'string' },
  agent: { type: 'string' },
  answer: { type: 'string' },
  lens: { type: 'string' },
  'allow-empty': { type: 'boolean' },
  review: { type: 'boolean' },
  strict: { type: 'boolean' },
} as const
const LENSES = ['all', 'navigator', 'friction', 'a11y']

interface Args {
  words: string[]
  /** Options with a value, by their name as typed: "--out". */
  values: Map<string, string>
  flags: Set<string>
  /** True when nothing was named and FLOWIE found the built site itself, so its hints leave the folder out too. */
  found?: boolean
}

function parse(args: string[]): Args {
  let read: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>
  try {
    read = parseArgs({ args, options: OPTIONS, allowPositionals: true, strict: true })
  } catch (error) {
    // Node's own words name the option; FLOWIE says it the way it says everything else.
    const code = (error as { code?: string }).code
    const option = /'(--?[\w-]+)/.exec(String((error as Error).message))?.[1] ?? ''
    if (code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION')
      throw new Error(`Unknown option ${option}. Run flowie-check --help.`)
    if (code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') throw new Error(`${option} needs a value.`)
    throw error
  }
  const parsed: Args = { words: read.positionals, values: new Map(), flags: new Set() }
  for (const [name, value] of Object.entries(read.values)) {
    // "--out=" is a value left out, not the folder the command ran in.
    if (typeof value === 'string' && !value.trim()) throw new Error(`--${name} needs a value.`)
    if (typeof value === 'string') parsed.values.set(`--${name}`, value)
    else if (value) parsed.flags.add(`--${name}`)
  }
  return parsed
}

/** The moment of the run where the person is, to the second, with the offset from UTC: 2026-11-27T21:14:05-08:00. */
function now(): string {
  const at = new Date()
  const two = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, '0')
  const offset = -at.getTimezoneOffset()
  const zone = `${offset < 0 ? '-' : '+'}${two(offset / 60)}:${two(offset % 60)}`
  const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`
  return `${day}T${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}${zone}`
}

function renderSaved(file: string, args: Args): number {
  const out = resolve(args.values.get('--out') ?? '.flowie/report.html')
  const report = readReport(file)
  writeSafely(out, renderReport(report))
  const facts = report.findings.filter((finding) => finding.kind === 'deterministic').length
  console.log(`FLOWIE report · ${report.target}`)
  console.log(
    `${facts === 1 ? '1 problem' : `${facts} problems`} · ${report.findings.length - facts} review findings`,
  )
  console.log(`Saved: ${out}`)
  return 0
}

/** Checks saved reports against the contract. A file may hold several, as a sweep's does. */
function validate(files: string[]): number {
  let worst = 0
  for (const file of files) {
    const reports = allReports(readFileSync(file, 'utf8'))
    if (reports.length === 0) {
      console.log(`  – ${file} · ${COPY.validNone}`)
      worst = Math.max(worst, NOT_CHECKED)
      continue
    }
    for (const report of reports) {
      const { problems, warnings } = conform(report)
      const { target, findings } = report as { target?: unknown; findings?: unknown }
      const count = Array.isArray(findings) ? findings.length : 0
      const verdict = problems.length ? COPY.validProblems(problems.length) : COPY.validOk
      const about = [file, String(target ?? ''), COPY.validFindings(count), verdict]
      console.log(`  ${problems.length ? '✗' : '✓'} ${about.filter(Boolean).join(' · ')}`)
      for (const problem of problems) console.log(`      problem: ${withoutControls(problem)}`)
      for (const warning of warnings) console.log(`      note: ${withoutControls(warning)}`)
      if (problems.length) worst = Math.max(worst, 1)
    }
  }
  return worst
}

/** Shown the short way when the file is inside the folder the command ran in. */
function shown(path: string): string {
  const inside = relative(process.cwd(), path)
  return inside.startsWith('..') ? path : inside
}

/** Reads the target the way its kind needs, or not at all when only an agent can read it. */
async function load(target: Target): Promise<Loaded | undefined> {
  if (!target.code) return undefined
  if (target.built) return loadBuilt(target.built.folder, target.built.routes)
  return target.type === 'url' ? loadUrls(target.typed) : loadFiles(target.typed)
}

/** What FLOWIE can hand an agent as text: the pages code read, or a written description. */
function contentOf(target: Target, loaded?: Loaded): Pick<Ask, 'content' | 'rendered'> {
  if (loaded)
    return {
      content: loaded.pages.map((page): Content => ({ name: page.name, text: page.html })),
      rendered: loaded.type !== 'files',
    }
  if (target.type === 'prose')
    return {
      content: target.typed.map((path) => ({ name: path, text: readFileSync(path, 'utf8') })),
    }
  return {}
}

/**
 * Gets an agent's answer to a prompt, one of three ways: from a file the person saved, from the
 * agent command they named, or not at all, in which case the prompt is saved for them to paste.
 * The prompt and the answer are both kept in the output folder, so what was asked and what came
 * back can always be read.
 */
async function answerTo(
  mode: Mode,
  ask: Ask,
  args: Args,
  folder: string,
  again: string,
  code: boolean,
): Promise<{
  text?: string
  answerPath: string
  notes: string[]
  ran?: { agent: string; seconds: number }
  /** True when no AI was named, so nothing was asked. */
  unnamed?: boolean
}> {
  const prompt = buildPrompt(ask)
  const promptPath = join(folder, `${mode}-prompt.md`)
  // A target too long to send whole is cut. The person is told, as the agent is.
  const cut = prompt.cut ? [COPY.promptCut(EMBED_LIMIT)] : []
  const answerPath = join(folder, `${mode}-answer.md`)
  writeSafely(promptPath, prompt.text)

  const saved = args.values.get('--answer')
  if (saved) return { text: readFileSync(saved, 'utf8'), answerPath: resolve(saved), notes: cut }

  // No AI named: say so now, before the code checks print, and a one-line reminder at the end.
  const agent = args.values.get('--agent') ?? process.env.FLOWIE_AGENT
  if (!agent) {
    const promptAt = shown(promptPath)
    console.log(noAiNote({ mode, promptPath: promptAt, again, code, inside: insideAgent() }))
    return { answerPath, notes: [COPY.notRun(COPY.aiLabel(mode)), ...cut], unnamed: true }
  }

  // The cost is said before the agent is asked. What the agent prints as it works is saved, not shown.
  console.log(`\n  ${COPY.sending(prompt.tokens, agent)}`)
  const waiting = waitingScreen()
  const answer = await askAgent(agent, prompt.text, promptPath)
  const logPath = join(folder, `${mode}-agent-log.txt`)
  writeSafely(logPath, answer.log)
  if (!answer.ok) {
    // What it answered before it failed is kept too, so the run can be read afterwards.
    if (answer.text.trim()) writeSafely(answerPath, answer.text)
    waiting.end(COPY.agentStopped)
    const last = lastLines(answer.log)
    const said = last.length ? [COPY.agentLastLines, ...last.map((line) => `  ${line}`)] : []
    const failed = [COPY.reviewFailed(answer.why), ...said, COPY.agentLog(shown(logPath))]
    return { answerPath, notes: [failed.join('\n  '), ...cut] }
  }
  waiting.end(COPY.doneIn(answer.seconds))
  writeSafely(answerPath, answer.text)
  return { text: answer.text, answerPath, notes: cut, ran: { agent, seconds: answer.seconds } }
}

interface Run {
  mode: 'review' | 'verify'
  typed: string[]
  target: Target
  loaded?: Loaded
  code?: Report
  /** The target as reports name it. */
  name: string
  date: string
  lens: string
  folder: string
  args: Args
  /** The targets as typed, and the command that adds a review, for the commands FLOWIE suggests. */
  said: string
  review: string
}

interface Reviewed {
  /** The joined report, or the code checks' own when no answer came back or it was turned away. */
  report?: Report
  notes: string[]
  ran?: { agent: string; seconds: number }
  nothingToVerify: boolean
}

/**
 * The AI half of a run: ask the agent (or take a pasted answer), check its answer against the
 * contract, and join it to the code checks' report. What the agent says never changes pass or fail.
 */
async function addReview(run: Run): Promise<Reviewed> {
  const { mode, typed, target, loaded, code, name, date, lens, folder, args } = run
  const notes: string[] = []
  let report = code
  let earlier: Finding[] | undefined
  if (mode === 'verify') {
    const last = previousReview(folder, name, code?.pages)
    if (!last) throw new Error(COPY.noEarlierReview(name))
    earlier = last.findings.filter((finding) => foundBy(last, finding) === 'model')
    if (earlier.length === 0) {
      const said = code ? [COPY.nothingToVerify, COPY.codeStands] : [COPY.nothingToVerify]
      return { report, notes: said, nothingToVerify: true }
    }
  }
  const envelope = { target: name, targetType: target.type, lens, date }
  const ask: Ask = { mode, typed, ...envelope, ...contentOf(target, loaded), code, earlier }
  const again =
    mode === 'verify' ? withFlags(command('verify', run.said), carried(args, false)) : run.review
  const answer = await answerTo(mode, ask, args, folder, again, Boolean(code))
  notes.push(...answer.notes)
  if (answer.text !== undefined) {
    const reviewed = takeReview(answer.text, envelope, code, earlier)
    if (reviewed.ok) {
      report = reviewed.report
      if (earlier)
        notes.push(COPY.verified(earlier.length - reviewed.findings.length, earlier.length))
    } else
      notes.push(
        [
          COPY.reviewRejected(reviewed.problems.length),
          ...reviewed.problems.slice(0, 10).map((problem) => `  - ${problem}`),
          COPY.answerSaved(shown(answer.answerPath)),
        ].join('\n  '),
      )
  }
  if (code && report === code && notes.length && !answer.unnamed) notes.push(COPY.codeStands)
  return { report, notes, ran: answer.ran, nothingToVerify: false }
}

/** Keeps the run: compared with the last run of the same target in the folder, saved to its history, and written out. */
function keep(folder: string, report: Report, review: string, pictures: Picture[]): void {
  const previous = previousRun(folder, report)
  if (previous) report.since = compare(previous, report)
  saveRun(folder, report)
  writeSafely(join(folder, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  // The pictures are for people, so only the report page holds them, never the report or its history.
  writeSafely(join(folder, 'report.html'), renderReport(report, { review, pictures }))
}

/** Only what code found decides pass or fail. What an agent found never does. */
function exitCodeOf(report: Report, strict: boolean, allowEmpty: boolean): number {
  const codeFound = report.findings.filter((finding) => foundBy(report, finding) === 'code')
  if (codeFound.some((finding) => strict || !isWarning(finding))) return 1
  if (nothingChecked(report) && !allowEmpty) return NOT_CHECKED
  return 0
}

async function check(typed: string[], args: Args, mode?: 'review' | 'verify'): Promise<number> {
  const target = classify(typed)
  const said = args.found ? '' : typed.map(shellWord).join(' ')
  // The command that adds a review to this run, as it can be copied: what was typed, and the flags it keeps.
  const review = withFlags(COPY.reviewCommand(said), carried(args, true))
  if (!target.code && !mode) throw new Error(COPY.needsReview(typed.join(', ')))
  const lens = args.values.get('--lens') ?? 'all'
  if (!LENSES.includes(lens)) throw new Error(`--lens is one of: ${LENSES.slice(1).join(', ')}.`)

  const folder = resolve(args.values.get('--out') ?? '.flowie')
  const date = now()
  const loaded = await load(target)
  const code = loaded && checkLoaded(loaded, date)
  const name = code?.target ?? typed.map(tidy).join(', ')

  // A page of a built site with no file of its own is said in the terminal too, not only in the report.
  const app = (loaded?.pages ?? []).filter((page) => page.app).map((page) => page.name)
  const notes = app.length ? [WORDS.servedByApp(app)] : []
  const reviewed: Reviewed = mode
    ? await addReview({
        mode,
        typed,
        target,
        loaded,
        code,
        name,
        date,
        lens,
        folder,
        args,
        said,
        review,
      })
    : { report: code, notes: [], nothingToVerify: false }
  notes.push(...reviewed.notes)
  const report = reviewed.report

  // Only an agent can read this target, and no review came back: nothing was checked.
  if (!report) {
    console.log(`\n  ${notes.join('\n\n  ')}\n`)
    return reviewed.nothingToVerify ? 0 : NOT_CHECKED
  }

  const pictures = (loaded?.pages ?? []).map((page) => ({
    page: page.name,
    file: page.kind === 'file',
    png: page.picture,
  }))
  keep(folder, report, review, pictures)
  const allowEmpty = args.flags.has('--allow-empty')
  const strict = args.flags.has('--strict')
  console.log(
    terminalSummary(report, {
      reportPath: shown(join(folder, 'report.html')),
      typed: said,
      review,
      notes,
      asked: Boolean(mode),
      ran: reviewed.ran,
      allowEmpty,
      strict,
    }),
  )
  return exitCodeOf(report, strict, allowEmpty)
}

/** The shape of a system, from an agent: saved as Markdown, not a report, because it holds no findings. */
async function map(typed: string[], args: Args): Promise<number> {
  const target = classify(typed)
  const folder = resolve(args.values.get('--out') ?? '.flowie')
  const loaded = await load(target)
  const name = loaded?.target ?? typed.map(tidy).join(', ')
  const date = now()
  const ask: Ask = {
    mode: 'map',
    target: name,
    typed,
    targetType: target.type,
    lens: 'all',
    date,
    ...contentOf(target, loaded),
  }
  const answer = await answerTo(
    'map',
    ask,
    args,
    folder,
    withFlags(
      command('map', args.found ? '' : typed.map(shellWord).join(' ')),
      carried(args, false),
    ),
    false,
  )
  if (answer.text === undefined) {
    console.log(`\n  ${answer.notes.join('\n\n  ')}\n`)
    return NOT_CHECKED
  }
  const missing = MAP_HEADINGS.filter(
    (heading) => !new RegExp(`^#{1,6}\\s*${heading}\\s*$`, 'im').test(answer.text!),
  )
  if (missing.length) {
    console.log(
      `\n  ${COPY.mapRejected(missing)}\n  ${COPY.answerSaved(shown(answer.answerPath))}\n`,
    )
    return NOT_CHECKED
  }
  const out = join(folder, 'map.md')
  writeSafely(
    out,
    `# FLOWIE map · ${name}\n\n${date} · written by an AI agent\n\n${answer.text.trim()}\n`,
  )
  console.log(`\n${withoutControls(answer.text.trim())}\n\n  ${COPY.mapSaved(shown(out))}\n`)
  return 0
}

async function main(argv: string[]): Promise<number> {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE)
    return 0
  }
  // The version alone, so it can be pasted into a bug report or read by a script.
  if (argv.includes('--version')) {
    console.log(toolVersion())
    return 0
  }
  const args = parse(argv)
  const [first, ...rest] = args.words
  // Nothing named to check: use the built site in the folder the command ran in, and say which folder it used.
  const asksAgent = first === 'verify' || first === 'map'
  const named = asksAgent ? rest : args.words
  if (!named.length) {
    const built = builtHere()
    if (built.length === 0) {
      console.log(`\n  ${COPY.noBuilt(BUILT_FOLDERS)}\n`)
      return NOT_CHECKED
    }
    // Two built sites, one perhaps left over from an old build: FLOWIE asks which, rather than pass a stale one.
    if (built.length > 1) {
      console.log(
        `\n  ${COPY.manyBuilt(built, command(asksAgent ? first! : '', `${built[0]}/`))}\n`,
      )
      return NOT_CHECKED
    }
    console.log(`\n  ${COPY.builtFound(built[0]!)}`)
    named.push(built[0]!)
    args.found = true
  }
  if (first === 'report') {
    if (!rest[0]) throw new Error('Give it the saved report to turn into a page.')
    return renderSaved(rest[0], args)
  }
  if (first === 'validate') {
    if (!rest.length) throw new Error('Give validate one or more saved reports.')
    return validate(rest)
  }
  const review = args.flags.has('--review')
  // A lens narrows a review. verify asks only about earlier findings and map draws no findings, so neither has one.
  if (args.values.has('--lens') && (!review || asksAgent))
    throw new Error('--lens goes with --review.')
  if (asksAgent) return first === 'map' ? map(rest, args) : check(rest, args, 'verify')
  for (const flag of ['--agent', '--answer'])
    if (args.values.has(flag) && !review)
      throw new Error(`${flag} goes with --review, verify or map.`)
  return check(args.words, args, review ? 'review' : undefined)
}

// Anything that goes wrong here means nothing was checked. It must never look like "a check failed".
main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code
  },
  (error: unknown) => {
    // Set apart and indented like every other message, so it reads as FLOWIE speaking, not as a crash.
    const message = withoutControls(inWords(error))
    console.error(
      `\n${message
        .split('\n')
        .map((line) => `  ${line}`)
        .join('\n')}\n`,
    )
    process.exitCode = NOT_CHECKED
  },
)
