// Writes FLOWIE's output files without ever following a link, so a link planted in the output folder can never send a write somewhere else.
import { randomBytes } from 'node:crypto'
import { lstatSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { COPY } from './report/copy.js'

/** Makes the folder if it is missing, and refuses it if it is a link to somewhere else. */
export function realFolder(folder: string): void {
  mkdirSync(folder, { recursive: true })
  if (lstatSync(folder).isSymbolicLink()) throw new Error(COPY.linkedFolder(folder))
}

/**
 * Writes a new file beside the old one and renames it into place. A rename replaces a link instead
 * of writing through it, and the new file is created only if nothing is there yet.
 */
export function writeSafely(path: string, text: string): void {
  const folder = dirname(path)
  realFolder(folder)
  const temp = join(folder, `.${basename(path)}.${randomBytes(6).toString('hex')}.tmp`)
  writeFileSync(temp, text, { encoding: 'utf8', flag: 'wx' })
  try {
    renameSync(temp, path)
  } catch (error) {
    rmSync(temp, { force: true })
    throw error
  }
}
