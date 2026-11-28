#!/usr/bin/env node
// The flowie-check command: run the code checks on an HTML file, or turn a saved FLOWIE report into the report page.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { checkFile } from './checks/run.js'
import { COPY } from './report/copy.js'
import { readReport } from './report/read.js'
import { renderReport } from './report/render.js'
import { terminalSummary } from './terminal.js'

const USAGE = `Usage:
  flowie-check <file.html> [--out <folder>]
  flowie-check report <saved-report> [--out <file>]

The first form checks an HTML file with code. No model is used, and the same
file gives the same report every time. It writes report.json and report.html
to .flowie/ (or the folder --out names) and exits 1 when a check fails.

The second form turns a saved FLOWIE report (JSON, or JSON inside a Markdown
file) into a page you can open in a browser.`

/** The value after a flag such as --out, or undefined. */
function option(args: string[], flag: string): string | undefined {
  const at = args.indexOf(flag)
  return at !== -1 ? args[at + 1] : undefined
}

/** Today's date where the person is, as YYYY-MM-DD. */
function today(): string {
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text, 'utf8')
}

function renderSaved(file: string, rest: string[]): number {
  const out = resolve(option(rest, '--out') ?? '.flowie/report.html')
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

function check(target: string, rest: string[]): number {
  if (/^https?:\/\//.test(target)) {
    console.error('Live URLs are not supported yet. Give it an HTML file for now.')
    return 2
  }
  if (!existsSync(target) || !statSync(target).isFile()) {
    console.error(`No file at ${target}. Give it the path to an HTML file.`)
    return 2
  }
  if (!/\.html?$/i.test(target)) {
    console.error(`${target} is not an HTML file. The code checks read .html files for now.`)
    return 2
  }
  const folder = resolve(option(rest, '--out') ?? '.flowie')
  const report = checkFile(target, target, today())
  write(join(folder, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  write(join(folder, 'report.html'), renderReport(report))

  // Shown the short way when the report is inside the folder the command ran in.
  const inside = relative(process.cwd(), join(folder, 'report.html'))
  const page = inside.startsWith('..') ? join(folder, 'report.html') : inside
  console.log(terminalSummary(report, page, target))
  if (rest.includes('--review')) console.log(`  ${COPY.reviewNotBuilt}\n`)
  return report.findings.length ? 1 : 0
}

function main(args: string[]): number {
  const [first, ...rest] = args
  if (first === undefined || first === '--help' || first === '-h') {
    console.log(USAGE)
    return 0
  }
  if (first === 'report') {
    if (!rest[0]) {
      console.log(USAGE)
      return 2
    }
    return renderSaved(rest[0], rest.slice(1))
  }
  return check(first, rest)
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
