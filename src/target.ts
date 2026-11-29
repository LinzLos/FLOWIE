// Works out what kind of thing the person pointed FLOWIE at, and whether the code checks can read it or only an AI agent can.
import { existsSync, statSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'

export interface Target {
  /** As the person typed them. */
  typed: string[]
  /** The contract's name for this kind of target. */
  type: 'files' | 'url' | 'folder' | 'screenshot' | 'prose' | 'mcp'
  /** True when the code checks can read it: HTML files or live pages. */
  code: boolean
}

/**
 * A path as FLOWIE names it: from the folder the command ran in when the file is inside it, in full
 * when it is not. The same file typed two ways gets one name.
 */
export function tidy(path: string): string {
  const inside = relative(process.cwd(), resolve(path))
  return inside.startsWith('..') ? resolve(path) : inside.split(sep).join('/') || '.'
}

const isUrl = (item: string) => /^https?:\/\//i.test(item)
const IMAGE = /\.(png|jpe?g|webp|gif)$/i
const WRITING = /\.(md|txt)$/i
const HTML = /\.html?$/i

export function classify(typed: string[]): Target {
  const live = typed.filter(isUrl)
  if (live.length && live.length < typed.length)
    throw new Error('Give it files or URLs in one run, not both.')
  if (live.length) {
    // A design tool's address opens a sign-in page in a browser, so only an agent connected to the tool can read it.
    const design = live.some((address) => /(^|\.)figma\.com$/i.test(new URL(address).hostname))
    return design ? { typed, type: 'mcp', code: false } : { typed, type: 'url', code: true }
  }
  for (const item of typed)
    if (!existsSync(item))
      throw new Error(
        `Nothing at ${item}. Give it a file, a folder or a URL that starts with http.`,
      )

  const every = (test: (item: string) => boolean) => typed.every(test)
  const isFile = (item: string) => statSync(item).isFile()
  if (every((item) => isFile(item) && HTML.test(item))) return { typed, type: 'files', code: true }
  if (every((item) => !isFile(item))) return { typed, type: 'folder', code: false }
  if (every((item) => isFile(item) && IMAGE.test(item)))
    return { typed, type: 'screenshot', code: false }
  if (every((item) => isFile(item) && WRITING.test(item)))
    return { typed, type: 'prose', code: false }
  return { typed, type: 'files', code: false }
}
