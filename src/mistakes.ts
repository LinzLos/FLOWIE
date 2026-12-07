// Turns anything that stopped a run into FLOWIE's own words: the system's messages ("ENOENT…") say what was wrong with the path, and a problem FLOWIE did not expect says so and where to report it.
import { relative } from 'node:path'
import { COPY } from './report/copy.js'

/** A path as the person would type it: short when it is inside the folder the command ran in. */
function shown(path: string): string {
  const inside = relative(process.cwd(), path)
  return inside && !inside.startsWith('..') ? inside : path
}

/** What stopped the run, as FLOWIE says it. */
export function inWords(error: unknown): string {
  if (!(error instanceof Error)) return COPY.unexpected(String(error))
  const { code, path } = error as NodeJS.ErrnoException
  // Reading a folder as a file names no path.
  if (code === 'EISDIR') return COPY.isAFolder(path ? shown(path) : undefined)
  if (code && path) {
    const where = shown(path)
    if (code === 'ENOENT') return COPY.nothingAt(where)
    if (code === 'EEXIST' || code === 'ENOTDIR') return COPY.isAFile(where)
    if (code === 'EACCES' || code === 'EPERM') return COPY.noPermission(where)
  }
  // FLOWIE's own messages are plain errors written for the person. Anything else was not expected.
  if (error.constructor === Error && !code) return error.message
  return COPY.unexpected(error.message)
}
