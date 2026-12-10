// Runs the code checks on one or more pages, from files or live URLs, and returns one FLOWIE report. No model is used and nothing is written.
import { readFileSync, realpathSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import type { Check } from './check.js'
import { controlHasEffect } from './control-has-effect.js'
import { countParity } from './count-parity.js'
import { enumerationOrder } from './enumeration-order.js'
import { findGroups, type Group } from './groups.js'
import { indexedOrder } from './indexed-order.js'
import { labelParity } from './label-parity.js'
import { operandOrder } from './operand-order.js'
import { renderedValue } from './rendered-value.js'
import { readUrl } from '../page/browser.js'
import { find, serveFolder } from '../page/serve.js'
import { HEADINGS, descendants, parsePage, type El, type Page } from '../page/read.js'
import { RULES } from '../report/rules.js'
import type { Finding, Report, RuleResult } from '../report/types.js'
import { RANK } from '../report/verdict.js'
import { CONTRACT_VERSION, scriptVersion, toolVersion } from '../report/versions.js'
import { tidy } from '../target.js'
import { WORDS } from './words.js'

/** The rules that run as code so far. Every other rule is reported as not checked. */
const CHECKS: Record<string, Check> = {
  'label-parity': labelParity,
  'count-parity': countParity,
  'indexed-order': indexedOrder,
  'control-has-effect': controlHasEffect,
  'enumeration-order': enumerationOrder,
  'operand-order': operandOrder,
  'rendered-value': renderedValue,
}

/** The rules code checks, for the rules page. */
export const codeChecks = (name: string) => name in CHECKS

/** The folder every path shares, so a run of several files has one short name: "examples/pages". */
function commonFolder(paths: string[]): string {
  const parts = paths.map((path) => dirname(path).split(/[\\/]/))
  const shared: string[] = []
  for (let i = 0; parts.every((list) => list[i] !== undefined && list[i] === parts[0]![i]); i++)
    shared.push(parts[0]![i]!)
  return shared.join('/') || '.'
}

/** Pages as read, with the name the run goes by. The AI review is handed the same pages code checked. */
export interface Loaded {
  pages: Page[]
  target: string
  type: 'files' | 'url' | 'folder'
  /** A built site's pages, by path. Kept even for one page, since every page of a site has the same target. */
  routes?: string[]
}

/** Reads HTML files. `typed` holds the paths as the person typed them. */
export function loadFiles(asTyped: string[]): Loaded {
  // One file has one name however it is typed ("x.html", "./x.html"), so its runs share one history.
  const typed = asTyped.map(tidy)
  const many = typed.length > 1
  // One file is named the short way, "settings.html". Several are named as typed, so two files called the same in different folders stay apart.
  const pages = typed.map((path) =>
    parsePage(readFileSync(path, 'utf8'), many ? path : basename(path)),
  )
  // Files from unrelated folders have no folder to be named by, so the run is named by its files.
  const folder = commonFolder(typed)
  const target = !many ? typed[0]! : folder === '.' ? typed.join(', ') : folder
  return { pages, target, type: 'files' }
}

/**
 * An address as FLOWIE names it: "http://localhost:5173/settings/" and "…/settings#billing" are the
 * same page as "…/settings", so they share one name and one history.
 */
function tidyUrl(url: URL): string {
  const path = url.pathname.replace(/\/+$/, '') || '/'
  return `${url.origin}${path === '/' ? '/' : path}${url.search}`
}

/**
 * Reads live pages in a real browser. Each address is asked for once first, so an error page
 * (404, 500) is reported as an error and never checked as if it were the page.
 */
export async function loadUrls(typed: string[]): Promise<Loaded> {
  const urls = typed.map((address) => new URL(address))
  for (const url of urls) {
    let status: number
    try {
      status = (await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) }))
        .status
    } catch {
      throw new Error(`Nothing answered at ${url.href}. Is the site running?`)
    }
    if (status >= 400)
      throw new Error(`${url.href} answered with an error (${status}), so nothing was checked.`)
  }
  if (urls.length === 1)
    return { pages: [await readUrl(urls[0]!.href)], target: tidyUrl(urls[0]!), type: 'url' }

  // Pages of one site are named by their path, "/billing". Pages of different sites keep their host.
  const oneSite = urls.every((url) => url.origin === urls[0]!.origin)
  const pages: Page[] = []
  for (const url of urls)
    pages.push(await readUrl(url.href, oneSite ? { name: `${url.pathname}${url.search}` } : {}))
  const target = oneSite ? urls[0]!.origin : [...new Set(urls.map((url) => url.host))].join(', ')
  return { pages, target, type: 'url' }
}

/**
 * Reads pages of a built site from its folder. FLOWIE serves the folder itself for the length of
 * the run and opens each page in a browser kept off the internet, so a page built by a script is
 * read as a visitor would see it, with no server for the developer to start.
 */
export async function loadBuilt(folder: string, routes: string[]): Promise<Loaded> {
  const target = tidy(folder)
  // Each page is found first, the way the server will find it: a page that is not there is said, not read.
  const root = realpathSync(folder)
  const found = routes.map((route) => find(root, new URL(route, 'http://flowie.invalid').pathname))
  const missing = routes.filter((_, index) => !found[index])
  if (missing.length) throw new Error(WORDS.noSuchPage(target, missing))
  const site = await serveFolder(folder)
  try {
    const pages: Page[] = []
    for (const [index, route] of routes.entries()) {
      // One page is named with its folder, "dist/". Several are named by their path, as pages of one site are.
      const name = routes.length > 1 ? route : `${target}${route}`
      const page = await readUrl(`${site.origin}${route}`, { name, offline: true })
      const how = found[index]
      if (how && 'app' in how && how.app) page.app = true
      pages.push(page)
    }
    return { pages, target, type: 'folder', routes }
  } finally {
    await site.close()
  }
}

/**
 * Runs the checks on pages already read. `date` is when the run happened; it is passed in, so the
 * same pages always give the same report, byte for byte, apart from that one time.
 */
export const checkLoaded = (loaded: Loaded, date: string): Report =>
  checkPages(loaded.pages, loaded.target, loaded.type, date, loaded.routes)

export const checkFiles = (typed: string[], date: string): Report =>
  checkLoaded(loadFiles(typed), date)

/** One file, with the report's target set by the caller. Kept for the tests and for single-file runs. */
export function checkFile(path: string, target: string, date: string): Report {
  return checkLoaded({ ...loadFiles([path]), target }, date)
}

/** A file with no content of its own and a script: the one thing code can prove about an empty read. */
const builtByScript = (page: Page) =>
  page.kind === 'file' &&
  !page.all.find((el) => el.tag === 'body')?.text &&
  page.all.some((el) => el.tag === 'script')

/** What was read, with counts, and which pages had nothing any rule applies to. */
function coverageOf(pages: Page[], groups: Group[][], empty: Page[]): string {
  const links = pages.flatMap((page) => page.all.filter((el) => el.tag === 'a')).length
  const headings = pages.flatMap((page) => page.all.filter((el) => HEADINGS.has(el.tag))).length
  const menus = groups.reduce((sum, list) => sum + list.length, 0)
  const parts = [
    pages.length === 1
      ? WORDS.read(pages[0]!, menus, links, headings)
      : WORDS.readMany(pages[0]!, pages.length, menus, links, headings),
  ]
  if (pages.length > 1 && empty.length) parts.push(WORDS.nothingOn(empty.map((page) => page.name)))
  const signIn = pages.filter(isSignIn).length
  if (signIn) parts.push(WORDS.signIn(signIn, pages.length))
  const app = pages.filter((page) => page.app)
  if (app.length) parts.push(WORDS.servedByApp(app.map((page) => page.name)))
  const scripted = pages.filter(builtByScript)
  if (scripted.length)
    parts.push(pages.length === 1 ? WORDS.builtByScript : WORDS.builtByScriptMany(scripted.length))
  return parts.join(' ')
}

/** Words that name signing in, in English: "Sign in", "Log in", "Send sign-in code", "Login". */
const SIGN_IN_WORDS = /\b(?:sign|log)[\s-]?(?:in|on)\b/i

/** What an input field asks for, as its type and autocomplete say: "password", "email", "one-time-code". */
const asks = (el: El, ...what: string[]) =>
  el.tag === 'input' &&
  [el.attrs.type ?? '', ...(el.attrs.autocomplete ?? '').split(/\s+/)].some((word) =>
    what.includes(word.trim().toLowerCase()),
  )

/** The form an element sits in, if any. */
function formOf(el: El): El | undefined {
  for (let up = el.parent; up; up = up.parent) if (up.tag === 'form') return up
  return undefined
}

/** A form's buttons, with the words they show. */
const buttonsOf = (form: El) =>
  descendants(form).flatMap((el) =>
    el.tag === 'button'
      ? [el.text]
      : el.tag === 'input' && ['submit', 'button'].includes(el.attrs.type?.toLowerCase() ?? '')
        ? [el.attrs.value ?? '']
        : [],
  )

/**
 * True when the page is a sign-in page. What is behind it was not read, so a clean result here says
 * nothing about the app. Code knows a sign-in by its form, the same on every run: a password field; a
 * one-time-code field; or an email or username field whose form has a button, or whose page has a
 * heading, that says sign in or log in. A newsletter box ("Subscribe") is not one. A sign-in that is only
 * a button ("Continue with Google") is not seen.
 */
const isSignIn = (page: Page) =>
  page.all.some(
    (el) =>
      asks(el, 'password', 'one-time-code') ||
      (asks(el, 'email', 'username') &&
        [
          ...buttonsOf(formOf(el) ?? el),
          ...page.all.filter((h) => HEADINGS.has(h.tag)).map((h) => h.text),
        ].some((words) => SIGN_IN_WORDS.test(words))),
  )

/** One rule's result over several pages: failed if any page failed, passed if any passed, otherwise nothing to check. */
function combine(rule: string, results: { page: Page; result: RuleResult }[], many: boolean) {
  if (!many) return results[0]!.result
  const failed = results.filter(({ result }) => result.status === 'failed')
  if (failed.length)
    return {
      rule,
      status: 'failed' as const,
      summary: WORDS.failedOn(failed.length, results.length),
    }
  const passed = results.filter(({ result }) => result.status === 'passed')
  if (passed.length === 0)
    return { rule, status: 'nothing-to-check' as const, summary: WORDS.nothingOnAny }
  return {
    rule,
    status: 'passed' as const,
    // A live page's location is a selector, which does not say which page; a file's already names the file.
    checked: passed.flatMap(({ page, result }) =>
      (result.checked ?? []).map((item) =>
        page.kind === 'url' && !item.where.includes(page.name)
          ? { ...item, where: `${item.where} · ${page.name}` }
          : item,
      ),
    ),
  }
}

/** A finding with its page added, keeping the fields in the order the contract lists them (page before key). */
function onPage({ key, ...finding }: Omit<Finding, 'id'>, page: string): Omit<Finding, 'id'> {
  return { ...finding, page, ...(key === undefined ? {} : { key }) }
}

function checkPages(
  pages: Page[],
  target: string,
  targetType: string,
  date: string,
  routes?: string[],
): Report {
  const many = pages.length > 1
  // Several pages are always listed. One page of a built site is listed too, so "since last run" never mixes up two pages of one site.
  const listed = many ? pages.map((page) => page.name) : routes
  const groups = pages.map(findGroups)

  const checks: RuleResult[] = []
  const found: Omit<Finding, 'id'>[] = []
  const looked = new Set<Page>()
  for (const rule of RULES) {
    const check = CHECKS[rule.name]
    if (!check) {
      checks.push({ rule: rule.name, status: 'not-checked' })
      continue
    }
    const results = pages.map((page, index) => {
      const outcome = check(page, groups[index]!)
      if (outcome.result.status !== 'nothing-to-check') looked.add(page)
      // One at a time: spreading a very long list into one call overflows the stack.
      for (const finding of outcome.findings)
        found.push(many ? onPage(finding, page.name) : finding)
      return { page, result: outcome.result }
    })
    checks.push(combine(rule.name, results, many))
  }

  // Worst first, as the contract asks. The sort is stable, so equal findings keep rule and page order.
  const unchecked = pages.filter((page) => !looked.has(page))
  const signIn = pages.filter(isSignIn).map((page) => page.name)
  const findings = [...found]
    .sort((a, b) => (RANK[b.severity] ?? 0) - (RANK[a.severity] ?? 0))
    .map((finding, index) => ({ id: `F${index + 1}`, ...finding }))
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const finding of findings) counts[finding.severity] += 1

  return {
    tool: 'FLOWIE',
    script_version: scriptVersion(),
    contract_version: CONTRACT_VERSION,
    target,
    target_type: targetType,
    lens: 'all',
    timestamp: date,
    engine: 'code',
    tool_version: toolVersion(),
    invariant_failures: findings.length,
    counts,
    findings,
    coverage: coverageOf(pages, groups, unchecked),
    checks,
    ...(listed ? { pages: listed } : {}),
    ...(many && unchecked.length ? { unchecked: unchecked.map((page) => page.name) } : {}),
    ...(signIn.length ? { sign_in: signIn } : {}),
  }
}
