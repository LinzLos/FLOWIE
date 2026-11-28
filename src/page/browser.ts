// Opens a live URL in a real browser already on the machine and reads the page as the browser built it, scripts included. Nothing is clicked or typed.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parsePage, type Page } from './read.js'

const MAC = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
]
const LINUX = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/usr/bin/microsoft-edge',
]
const WINDOWS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]

export const NO_BROWSER =
  'No Chrome, Chromium, Edge or Brave found. Install one, or set FLOWIE_BROWSER to the path of one.'

/** The browser to use: the one FLOWIE_BROWSER names, or the first usual one that exists. */
export function findBrowser(): string | undefined {
  const named = process.env.FLOWIE_BROWSER
  if (named) return existsSync(named) ? named : undefined
  const usual = process.platform === 'darwin' ? MAC : process.platform === 'win32' ? WINDOWS : LINUX
  return usual.find((path) => existsSync(path))
}

/** How locations name a live page: the address without "http://" or a trailing slash. */
const nameOf = (url: URL) => `${url.host}${url.pathname.replace(/\/$/, '')}${url.search}`

/**
 * Reads `address` with a fresh, empty browser profile, so no saved sign-in or cookie of the person's is used.
 * The browser gets a fixed five seconds of page time to finish building the page, then prints what it built.
 */
export function readUrl(address: string): Page {
  const url = new URL(address)
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new Error(`${address} is not an http or https address.`)
  const browser = findBrowser()
  if (!browser) throw new Error(NO_BROWSER)

  const profile = mkdtempSync(join(tmpdir(), 'flowie-'))
  let html: string
  try {
    html = execFileSync(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        `--user-data-dir=${profile}`,
        '--virtual-time-budget=5000',
        '--dump-dom',
        url.href,
      ],
      {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        timeout: 60_000,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
  } catch {
    throw new Error(`The browser could not open ${address}.`)
  } finally {
    rmSync(profile, { recursive: true, force: true })
  }
  // The browser shows its own error page when nothing answers at the address.
  if (!html.trim() || html.includes('id="main-frame-error"'))
    throw new Error(`Nothing answered at ${address}. Is the site running?`)
  return parsePage(html, nameOf(url), 'url')
}
