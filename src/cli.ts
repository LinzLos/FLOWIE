#!/usr/bin/env node
// The flowie-check command. So far it has one job: turn a saved FLOWIE report into the report page.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { readReport } from './report/read.js'
import { renderReport } from './report/render.js'

const USAGE = `Usage:
  flowie-check report <saved-report> [--out <file>]

Turns a saved FLOWIE report (JSON, or JSON inside a Markdown file) into a page
you can open in a browser. The page is written to .flowie/report.html unless
--out says otherwise.`

function main(args: string[]): number {
  const [command, file, ...rest] = args
  if (command !== 'report' || !file) {
    console.log(USAGE)
    return command === undefined || command === '--help' ? 0 : 2
  }
  const outFlag = rest.indexOf('--out')
  const out = resolve(
    outFlag !== -1 && rest[outFlag + 1] ? rest[outFlag + 1]! : '.flowie/report.html',
  )

  const report = readReport(file)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, renderReport(report), 'utf8')

  const facts = report.findings.filter((finding) => finding.kind === 'deterministic').length
  console.log(`FLOWIE report · ${report.target}`)
  console.log(
    `${facts === 1 ? '1 problem' : `${facts} problems`} · ${report.findings.length - facts} review findings`,
  )
  console.log(`Saved: ${out}`)
  return 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
