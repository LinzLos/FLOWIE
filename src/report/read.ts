// Finds the FLOWIE report object inside a saved report file or an agent's answer, which may be bare JSON or JSON inside other text.
import { readFileSync } from 'node:fs'
import { parseUntrusted } from '../untrusted.js'
import type { Report } from './types.js'

/** A brace that never closes is skipped and the search goes on; after this many, it stops, so a text full of them cannot keep it busy for hours. */
const UNCLOSED_LIMIT = 50

/** Returns the text of each top-level `{...}` block, respecting strings and escapes. */
function objectTexts(text: string): string[] {
  const found: string[] = []
  let index = 0
  let unclosed = 0
  while (index < text.length && unclosed < UNCLOSED_LIMIT) {
    const start = text.indexOf('{', index)
    if (start === -1) break
    let depth = 0
    let inString = false
    let escaped = false
    let end = -1
    for (let cursor = start; cursor < text.length; cursor += 1) {
      const char = text[cursor]
      if (inString) {
        if (escaped) escaped = false
        else if (char === '\\') escaped = true
        else if (char === '"') inString = false
      } else if (char === '"') inString = true
      else if (char === '{') depth += 1
      else if (char === '}') {
        depth -= 1
        if (depth === 0) {
          end = cursor
          break
        }
      }
    }
    // A brace that never closes (a stray one in a sentence, or an odd quote after it) is skipped,
    // not treated as the end of the text: the report may still follow it.
    if (end === -1) {
      unclosed += 1
      index = start + 1
      continue
    }
    found.push(text.slice(start, end + 1))
    index = end + 1
  }
  return found
}

/**
 * The first FLOWIE report in a piece of text, or none; the last one when `last` is set. An agent's
 * answer may wrap its report in a sentence or a code fence, and an agent that repeats the prompt
 * first would repeat the contract's example report too, so an answer is read from the end.
 */
export function findReport(text: string, last = false): Report | undefined {
  const candidates = objectTexts(text)
  if (last) candidates.reverse()
  for (const candidate of candidates) {
    try {
      const parsed: unknown = parseUntrusted(candidate)
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        (parsed as { tool?: unknown }).tool === 'FLOWIE' &&
        Array.isArray((parsed as { findings?: unknown }).findings)
      ) {
        return parsed as Report
      }
    } catch {
      // Not JSON; keep looking.
    }
  }
  return undefined
}

/** Every object in a piece of text that says it is a FLOWIE report, well-formed or not. A sweep file holds one per target. */
export function allReports(text: string): unknown[] {
  const found: unknown[] = []
  for (const candidate of objectTexts(text)) {
    try {
      const parsed: unknown = parseUntrusted(candidate)
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        (parsed as { tool?: unknown }).tool === 'FLOWIE'
      )
        found.push(parsed)
    } catch {
      // Not JSON; keep looking.
    }
  }
  return found
}

export function readReport(path: string): Report {
  const report = findReport(readFileSync(path, 'utf8'))
  if (!report) throw new Error(`No FLOWIE report found in ${path}`)
  return report
}
