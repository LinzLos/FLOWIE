// Works out what kind of thing the person pointed FLOWIE at, and whether the code checks can read it or only an AI agent can.
import { existsSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

export interface Target {
  /** As the person typed them. */
  typed: string[]
  /** The contract's name for this kind of target. */
  type: 'files' | 'url' | 'folder' | 'screenshot' | 'prose' | 'mcp'
  /** True when the code checks can read it: HTML files, live pages, or a built site's folder. */
  code: boolean
  /** A built site: the folder FLOWIE serves, and the pages of it to check. */
  built?: { folder: string; routes: string[] }
}

/** A live address, not a path. */
const isUrl = (item: string) => /^https?:\/\//i.test(item)

/**
 * A path as FLOWIE names it: from the folder the command ran in when the file is inside it, in full
 * when it is not. The same file typed two ways gets one name.
 */
export function tidy(path: string): string {
  // An address is not a path: "https://www.figma.com/..." stays as it was typed.
  if (isUrl(path)) return path
  const inside = relative(process.cwd(), resolve(path))
  return inside.startsWith('..') ? resolve(path) : inside.split(sep).join('/') || '.'
}

const IMAGE = /\.(png|jpe?g|webp|gif)$/i
const WRITING = /\.(md|txt)$/i
const HTML = /\.html?$/i

/** A folder that holds a built site: it has the page a host would serve first. */
const isBuilt = (item: string) =>
  existsSync(item) && statSync(item).isDirectory() && existsSync(join(item, 'index.html'))

/** Where build tools put a built site, in the order FLOWIE looks: Vite, Create React App, Next.js export. */
export const BUILT_FOLDERS = ['dist', 'build', 'out']

/** The built sites in the folder the command ran in, for when nothing was named. More than one is not guessed between. */
export const builtHere = (): string[] => BUILT_FOLDERS.filter(isBuilt)

export function classify(typed: string[]): Target {
  // A built folder, then the pages of it to check, each a path that starts with "/": dist/ /settings /billing
  const [first, ...rest] = typed
  if (first && isBuilt(first)) {
    const stray = rest.find((item) => !item.startsWith('/'))
    if (stray)
      throw new Error(
        `After a built folder, name its pages as paths that start with "/" (for example /settings). "${stray}" is not one.`,
      )
    return {
      typed,
      type: 'folder',
      code: true,
      built: { folder: first, routes: rest.length ? rest : ['/'] },
    }
  }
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
