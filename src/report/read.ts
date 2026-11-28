// Finds the FLOWIE report object inside a saved report file, which may be bare JSON or JSON inside a Markdown file.
import { readFileSync } from 'node:fs'
import type { Report } from './types.js'

/** Returns the text of each top-level `{...}` block, respecting strings and escapes. */
function objectTexts(text: string): string[] {
  const found: string[] = []
  let index = 0
  while (index < text.length) {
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
    if (end === -1) break
    found.push(text.slice(start, end + 1))
    index = end + 1
  }
  return found
}

export function readReport(path: string): Report {
  const text = readFileSync(path, 'utf8')
  for (const candidate of objectTexts(text)) {
    try {
      const parsed: unknown = JSON.parse(candidate)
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
  throw new Error(`No FLOWIE report found in ${path}`)
}
