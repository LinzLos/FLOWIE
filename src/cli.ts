#!/usr/bin/env node
// The flowie-check command: run the code checks on an HTML file or a live URL, or turn a saved FLOWIE report into the report page.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { checkFiles, checkUrls } from './checks/run.js'
import { compare, previousRun, saveRun } from './history.js'
import { COPY } from './report/copy.js'
import { readReport } from './report/read.js'
import { renderReport } from './report/render.js'
import { nothingChecked } from './report/verdict.js'
import { terminalSummary } from './terminal.js'

const USAGE = `Usage:
  flowie-check <file.html or URL>... [--out <folder>] [--allow-empty]
  flowie-check report <saved-report> [--out <file>]

The first form checks one or more pages with code: HTML files, or live URLs
opened in a browser already on this machine (nothing is clicked). Several
pages give one report with a row for each. No model is used, and
the same page gives the same findings every time. It writes report.json and
report.html to .flowie/ (or the folder --out names), keeps every run under
runs/ there, and says what changed since the last run of the same page.

The second form turns a saved FLOWIE report (JSON, or JSON inside a Markdown
file) into a page you can open in a browser.

Exit codes:
  0  every check passed
  1  a check failed
  2  nothing was checked: the page could not be read, had nothing the checks
     apply to (pass --allow-empty if that is expected), or the command was wrong`

/** Exit code for "FLOWIE did not check anything", kept apart from 1, "a check failed". */
const NOT_CHECKED = 2

/** Flags that take a value, and flags that stand alone. Anything else is a mistake worth stopping for. */
const WITH_VALUE = new Set(['--out'])
const ALONE = new Set(['--allow-empty', '--review'])

interface Args {
  words: string[]
  out?: string
  flags: Set<string>
}

function parse(args: string[]): Args {
  const parsed: Args = { words: [], flags: new Set() }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (WITH_VALUE.has(arg)) {
      const value = args[++i]
      if (value === undefined || value.startsWith('--')) throw new Error(`${arg} needs a value.`)
      parsed.out = value
    } else if (ALONE.has(arg)) parsed.flags.add(arg)
    else if (arg.startsWith('-')) throw new Error(`Unknown option ${arg}. Run flowie-check --help.`)
    else parsed.words.push(arg)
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

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text, 'utf8')
}

function renderSaved(file: string, args: Args): number {
  const out = resolve(args.out ?? '.flowie/report.html')
  const report = readReport(file)
  write(out, renderReport(report))
  const facts = report.findings.filter((finding) => finding.kind === 'deterministic').length
  console.log(`FLOWIE report · ${report.target}`)
  console.log(
    `${facts === 1 ? '1 problem' : `${facts} problems`} · ${report.findings.length - facts} review findings`,
  )
  console.log(`Saved: ${out}`)
  return 0
}

async function check(targets: string[], args: Args): Promise<number> {
  const live = targets.filter((target) => /^https?:\/\//i.test(target))
  if (live.length && live.length < targets.length)
    throw new Error('Give it files or URLs in one run, not both.')
  for (const target of live.length ? [] : targets) {
    if (!existsSync(target) || !statSync(target).isFile())
      throw new Error(`No file at ${target}. Give it an HTML file or a URL that starts with http.`)
    if (!/\.html?$/i.test(target))
      throw new Error(`${target} is not an HTML file. The code checks read .html files and URLs.`)
  }

  const folder = resolve(args.out ?? '.flowie')
  const report = live.length ? await checkUrls(targets, now()) : checkFiles(targets, now())
  // Compared with the last run of this target kept in the same folder, when there is one.
  const previous = previousRun(folder, report)
  if (previous) report.since = compare(previous, report)
  saveRun(folder, report)
  write(join(folder, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  write(join(folder, 'report.html'), renderReport(report))

  // Shown the short way when the report is inside the folder the command ran in.
  const inside = relative(process.cwd(), join(folder, 'report.html'))
  const page = inside.startsWith('..') ? join(folder, 'report.html') : inside
  console.log(terminalSummary(report, page, targets.join(' ')))
  if (args.flags.has('--review')) console.log(`  ${COPY.reviewNotBuilt}\n`)

  if (report.findings.length) return 1
  if (nothingChecked(report) && !args.flags.has('--allow-empty')) {
    console.log(`  ${COPY.notAPass}\n`)
    return NOT_CHECKED
  }
  return 0
}

async function main(argv: string[]): Promise<number> {
  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE)
    return 0
  }
  const args = parse(argv)
  const [first, second] = args.words
  if (!first) throw new Error('Give it an HTML file or a URL. Run flowie-check --help.')
  if (first === 'report') {
    if (!second) throw new Error('Give it the saved report to turn into a page.')
    return renderSaved(second, args)
  }
  return check(args.words, args)
}

// Anything that goes wrong here means nothing was checked. It must never look like "a check failed".
main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = NOT_CHECKED
  },
)
