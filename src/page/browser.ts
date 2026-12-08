// Opens a live URL in a real browser already on the machine and reads the page as the browser built it, scripts included. Nothing is clicked or typed.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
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
  '/usr/bin/brave-browser',
  '/snap/bin/brave',
]
const WINDOWS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
  // Chromium, and Brave or Chrome installed for one person only, go in the person's own app folder.
  ...[
    'Chromium\\Application\\chrome.exe',
    'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'Google\\Chrome\\Application\\chrome.exe',
  ].map((path) => `${process.env.LOCALAPPDATA ?? '%LOCALAPPDATA%'}\\${path}`),
]

/** The usual places, by system: every browser the "no browser" message names is looked for on each. */
export const USUAL: Record<string, string[]> = { darwin: MAC, linux: LINUX, win32: WINDOWS }

/** Why there is no browser to use: the one FLOWIE_BROWSER names is not there, or none of the usual ones is. */
export function noBrowser(): string {
  const named = process.env.FLOWIE_BROWSER
  return named
    ? `FLOWIE_BROWSER is set to ${named}, and there is no browser there. Fix the path, or unset FLOWIE_BROWSER to use the Chrome, Chromium, Edge or Brave in the usual place.`
    : 'No Chrome, Chromium, Edge or Brave found. Install one, or set FLOWIE_BROWSER to the path of one.'
}

/** The browser to use: the one FLOWIE_BROWSER names, or the first usual one that exists. */
export function findBrowser(): string | undefined {
  const named = process.env.FLOWIE_BROWSER
  if (named) return existsSync(named) ? named : undefined
  const usual = USUAL[process.platform] ?? LINUX
  return usual.find((path) => existsSync(path))
}

/** How locations name a live page: the address without "http://" or a trailing slash. */
const nameOf = (url: URL) => `${url.host}${url.pathname.replace(/\/$/, '')}${url.search}`

/** How a page is read. */
export interface Reading {
  /** How the page is named in the report, when not by its address. */
  name?: string
  /**
   * Keeps the browser off the internet: every address but this machine's own fails. Used for a built
   * folder FLOWIE serves itself, so a page can send nothing out and reads the same on every run.
   */
  offline?: boolean
}

/** Every request that is not to this machine is sent to a port nothing listens on, and no outside name is looked up. */
const OFFLINE = [
  '--proxy-server=http://127.0.0.1:9',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-sync',
]

/** The size of the window a page is read and pictured in: a laptop screen. */
export const SCREEN = { width: 1280, height: 800 }

/**
 * Runs the browser once on `url` with a fresh, empty profile, so no saved sign-in or cookie of the
 * person's is used, and removes the profile after. The browser gets a fixed five seconds of page time
 * to finish building the page. `action` says what it hands back: the page it built, or a picture.
 */
async function runBrowser(browser: string, url: URL, reading: Reading, action: string[]) {
  const profile = mkdtempSync(join(tmpdir(), 'flowie-'))
  // A page's own calls (WebRTC) go around a proxy. Chrome ignores the command-line switch for this, so the
  // rule is written where Chrome reads it: the new profile's preferences. test/security.test.mjs measures it.
  if (reading.offline) {
    mkdirSync(join(profile, 'Default'))
    writeFileSync(
      join(profile, 'Default', 'Preferences'),
      JSON.stringify({ webrtc: { ip_handling_policy: 'disable_non_proxied_udp' } }),
    )
  }
  const tidy = () => {
    try {
      rmSync(profile, { recursive: true, force: true })
    } catch {
      // The browser may still hold a file for a moment as it closes. The folder is in the temp folder either way.
    }
  }
  // Stopped with Ctrl-C (the browser is stopped with it) or by the system: the empty profile goes too.
  const stopped = (signal: NodeJS.Signals) => {
    tidy()
    process.exit(signal === 'SIGINT' ? 130 : 143)
  }
  process.once('SIGINT', stopped)
  process.once('SIGTERM', stopped)
  try {
    const run = await promisify(execFile)(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        `--user-data-dir=${profile}`,
        `--window-size=${SCREEN.width},${SCREEN.height}`,
        '--virtual-time-budget=5000',
        ...(reading.offline ? OFFLINE : []),
        ...action.map((part) => part.replace('{profile}', profile)),
        url.href,
      ],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60_000 },
    )
    const picture = join(profile, 'first-screen.png')
    return { html: run.stdout, picture: existsSync(picture) ? readFileSync(picture) : undefined }
  } finally {
    process.off('SIGINT', stopped)
    process.off('SIGTERM', stopped)
    tidy()
  }
}

/**
 * Reads `address` as the browser builds it, then opens it once more to picture its first screen, so the
 * report can show what was read. A picture the browser cannot take is left out; the read still counts.
 */
export async function readUrl(address: string, reading: Reading = {}): Promise<Page> {
  const url = new URL(address)
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new Error(`${address} is not an http or https address.`)
  const browser = findBrowser()
  if (!browser) throw new Error(noBrowser())

  let html: string
  try {
    html = (await runBrowser(browser, url, reading, ['--dump-dom'])).html
  } catch {
    throw new Error(`The browser could not open ${address}.`)
  }
  // The browser shows its own error page when nothing answers at the address.
  if (!html.trim() || html.includes('id="main-frame-error"'))
    throw new Error(`Nothing answered at ${address}. Is the site running?`)
  const page = parsePage(html, reading.name ?? nameOf(url), 'url')
  try {
    const shot = ['--hide-scrollbars', '--force-device-scale-factor=1']
    page.picture = (
      await runBrowser(browser, url, reading, [...shot, '--screenshot={profile}/first-screen.png'])
    ).picture
  } catch {
    // No picture: the report says so, and what was read is checked all the same.
  }
  return page
}
