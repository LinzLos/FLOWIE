#!/usr/bin/env node
// The flowie-check command: run the code checks on an HTML file or a live URL, or turn a saved FLOWIE report into the report page.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { checkFile, checkUrl } from './checks/run.js'
import { COPY } from './report/copy.js'
import { readReport } from './report/read.js'
import { renderReport } from './report/render.js'
import { terminalSummary } from './terminal.js'

const USAGE = `Usage:
  flowie-check <file.html or URL> [--out <folder>]
  flowie-check report <saved-report> [--out <file>]

The first form checks a page with code: an HTML file, or a live URL opened in
a browser already on this machine (nothing is clicked). No model is used, and
the same page gives the same report every time. It writes report.json and
report.html to .flowie/ (or the folder --out names) and exits 1 when a check
fails.

The second form turns a saved FLOWIE report (JSON, or JSON inside a Markdown
file) into a page you can open in a browser.`

/** The value after a flag such as --out, or undefined. */
function option(args: string[], flag: string): string | undefined {
  const at = args.indexOf(flag)
  return at !== -1 ? args[at + 1] : undefined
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
  const live = /^https?:\/\//i.test(target)
  if (!live && (!existsSync(target) || !statSync(target).isFile())) {
    console.error(`No file at ${target}. Give it an HTML file or a URL that starts with http.`)
    return 2
  }
  if (!live && !/\.html?$/i.test(target)) {
    console.error(`${target} is not an HTML file. The code checks read .html files and URLs.`)
    return 2
  }
  const folder = resolve(option(rest, '--out') ?? '.flowie')
  let report
  try {
    report = live ? checkUrl(target, now()) : checkFile(target, target, now())
  } catch (error) {
    // A page that could not be read is not a pass and not a fail.
    console.error(error instanceof Error ? error.message : String(error))
    return 2
  }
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
