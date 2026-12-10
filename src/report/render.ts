// Turns a FLOWIE report into one self-contained HTML page, built with Tiny Wire.
import { createHash } from 'node:crypto'
import { packageBytes, packageText } from '../package.js'
import { conform } from './conform.js'
import { COPY, SOURCES, type Source } from './copy.js'
import { RULES, holdsFor, titleFor } from './rules.js'
import type { Finding, Report, RuleResult } from './types.js'
import {
  codeRan,
  foundBy,
  isWarning,
  modelRan,
  nothingChecked,
  nowChanged,
  onlySignIn,
  RANK,
  onlyText,
} from './verdict.js'

/** Lists longer than this show the first few and a "Show all" button. */
const LIST_LIMIT = 10

const asset = packageText

/**
 * The report's fonts, carried inside it so that opening a report never reaches the internet.
 * Tiny Wire's own fonts.css loads them from Google, so the report leaves that file out.
 */
export const FONTS = [
  { family: 'Host Grotesk', file: 'host-grotesk-latin.woff2', weight: '400 700' },
  { family: 'DM Sans', file: 'dm-sans-latin.woff2', weight: '400 600' },
  { family: 'Monofett', file: 'monofett-zunigo.woff2', weight: '400' },
]

function fontFaces(): string {
  return FONTS.map(({ family, file, weight }) => {
    const data = packageBytes(`assets/fonts/${file}`)
    return `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weight}; font-display: swap; src: url(data:font/woff2;base64,${data.toString('base64')}) format('woff2'); }`
  }).join('\n')
}

/** Report text comes from the page under review, so it is never trusted as HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * The time of the run as people read it: "27 Nov 2026, 9:14:05 PM UTC-8". The clock time is shown as
 * the report recorded it, never moved to the reader's time zone, so a report reads the same anywhere;
 * the zone it was recorded in is named, so a reader elsewhere is not misled.
 * A report that recorded only a date shows only the date.
 */
function formatDate(timestamp: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(timestamp)
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined
  if (!match || !month) return timestamp
  const day = `${Number(match[3])} ${month} ${match[1]}`
  if (match[4] === undefined) return day
  const hour = Number(match[4])
  return `${day}, ${hour % 12 || 12}:${match[5]}:${match[6] ?? '00'} ${hour < 12 ? 'AM' : 'PM'}${zoneOf(timestamp)}`
}

/** The zone a time was recorded in, from its offset: " UTC", " UTC-8", " UTC+5:30"; nothing if it has none. */
function zoneOf(timestamp: string): string {
  if (/Z$/i.test(timestamp)) return ' UTC'
  const offset = /T[\d:.]+([+-])(\d{2}):?(\d{2})$/.exec(timestamp)
  if (!offset) return ''
  const [, sign, hours, minutes] = offset
  if (Number(hours) === 0 && Number(minutes) === 0) return ' UTC'
  return ` UTC${sign}${Number(hours)}${minutes === '00' ? '' : `:${minutes}`}`
}

function yearOf(timestamp: string): string {
  return /^(\d{4})/.exec(timestamp)?.[1] ?? String(new Date().getFullYear())
}

/** The target as people say it: without the "http://" in front. */
function displayTarget(target: string): string {
  return target.replace(/^https?:\/\//, '')
}

const CHEVRON =
  '<svg class="accordion-trigger-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>'

const badge = (count: number) => `<span class="badge">${count}</span>`

type Dot = 'red' | 'warn' | 'green' | 'muted'

/** One group that opens and closes. `title` is plain text; `body` is already HTML. */
function group(
  open: boolean,
  title: string,
  count: number | undefined,
  body: string,
  dot?: Dot,
): string {
  const mark = dot ? `<span class="dot dot-${dot}" aria-hidden="true"></span>` : ''
  return `<div class="accordion-item" data-state="${open ? 'open' : 'closed'}">
        <button class="accordion-trigger" aria-expanded="${open}">
          <span>${mark}${escapeHtml(title)}${count === undefined ? '' : ` ${badge(count)}`}</span>
          ${CHEVRON}
        </button>
        <div class="accordion-content">
          ${body}
        </div>
      </div>`
}

const accordion = (items: string[]) =>
  `<div class="accordion">\n      ${items.join('\n      ')}\n    </div>`

/** The first ten rows, then "Showing 10 of N." and a button that reveals the rest. */
function capped(rows: string[]): string {
  if (rows.length <= LIST_LIMIT) return rows.join('\n          ')
  const shown = rows.slice(0, LIST_LIMIT).join('\n          ')
  const rest = rows.slice(LIST_LIMIT).join('\n          ')
  return `${shown}
          <div data-more hidden>
          ${rest}
          </div>
          <div class="report-line" data-more-row>
            <span>${COPY.showing(LIST_LIMIT, rows.length)}</span>
            <span class="report-more"><button class="btn btn-secondary btn-sm" data-show-all>${COPY.showAll(rows.length)}</button></span>
          </div>`
}

function numbered(items: string[]): string {
  const li = (item: string) => `<li>${escapeHtml(item)}</li>`
  if (items.length <= LIST_LIMIT) return `<ol class="report-list">${items.map(li).join('')}</ol>`
  return `<ol class="report-list">${items.slice(0, LIST_LIMIT).map(li).join('')}<span data-more hidden style="display: contents;">${items.slice(LIST_LIMIT).map(li).join('')}</span></ol>
          <div class="report-line" data-more-row>
            <span>${COPY.showing(LIST_LIMIT, items.length)}</span>
            <span class="report-more"><button class="btn btn-secondary btn-sm" data-show-all>${COPY.showAll(items.length)}</button></span>
          </div>`
}

/** One finding. `warning` marks a code finding that is reported but does not fail the build; an AI finding is never one. */
function findingRow(
  finding: Finding,
  withConsequence: boolean,
  label = '',
  warning = false,
): string {
  const consequence =
    withConsequence && finding.consequence
      ? `\n            <span>${escapeHtml(finding.consequence)}</span>`
      : ''
  const fix = finding.fix ? `\n            <span>${COPY.fix} ${escapeHtml(finding.fix)}</span>` : ''
  const unverified =
    finding.verified === false ? ` <span class="tag tag-warn">${COPY.unverified}</span>` : ''
  const warningTag = warning ? `<span class="tag tag-warn">${COPY.tagWarning}</span> ` : ''
  return `<div class="report-line">
            <strong>${warningTag}${label}${escapeHtml(finding.defect)}</strong>${consequence}${fix}
            <span class="report-where">${escapeHtml(finding.location)}${unverified}</span>
          </div>`
}

/** The heuristic or candidate a finding is named for, as words: "information access cost". */
const named = (finding: Finding) => finding.invariant.replace(/^[a-z]+:/, '').replaceAll('-', ' ')

/** Marks a finding the run before this one did not have, or one that changed between warning and error since. */
function newTag(finding: Finding, marks: Marks): string {
  if (marks.added.has(finding.id)) return `<span class="tag tag-info">${COPY.tagNew}</span> `
  if (!marks.changed.has(finding.id)) return ''
  return `<span class="tag tag-info">${isWarning(finding) ? COPY.tagNowWarning : COPY.tagNowError}</span> `
}

/** What "since last run" marks on each finding. */
interface Marks {
  added: Set<string>
  changed: Set<string>
}
const NO_MARKS: Marks = { added: new Set(), changed: new Set() }

/** Findings gathered under their rule, worst rule first, then the rule with the most. */
function byRule(findings: Finding[]): [string, Finding[]][] {
  const groups = new Map<string, Finding[]>()
  // Added in place and compared one by one, so a page with many thousands of findings stays quick.
  for (const finding of findings) {
    const list = groups.get(finding.invariant)
    if (list) list.push(finding)
    else groups.set(finding.invariant, [finding])
  }
  const worst = (list: Finding[]) =>
    list.reduce((most, finding) => Math.max(most, RANK[finding.severity] ?? 0), 0)
  return [...groups.entries()].sort(([, a], [, b]) => worst(b) - worst(a) || b.length - a.length)
}

/** A rule's dot for code findings: red when any of them fails the build, amber when all are warnings. */
const dotFor = (list: Finding[]): Dot => (list.every(isWarning) ? 'warn' : 'red')

function problemItems(facts: Finding[], byCode: boolean, added: Marks = NO_MARKS): string[] {
  return byRule(facts).map(([rule, list]) =>
    group(
      true,
      titleFor(rule, byCode),
      list.length,
      capped(
        list.map((finding) =>
          findingRow(finding, !byCode, newTag(finding, added), byCode && isWarning(finding)),
        ),
      ),
      byCode ? dotFor(list) : 'red',
    ),
  )
}

function pageItems(
  facts: Finding[],
  pages: string[],
  source: Source,
  added: Marks,
  unchecked: string[],
): string[] {
  const onPage = (page: string) => facts.filter((finding) => finding.page === page)
  const withProblems = pages
    .filter((page) => onPage(page).length > 0)
    .sort((a, b) => onPage(b).length - onPage(a).length)
  // A page nothing was checked on is not a clean page, so it gets its own group.
  const empty = pages.filter((page) => unchecked.includes(page))
  const clean = pages.filter((page) => onPage(page).length === 0 && !unchecked.includes(page))
  const items = withProblems.map((page, index) => {
    const body = byRule(onPage(page))
      .map(
        ([rule, list]) =>
          `<div class="report-sub">${escapeHtml(titleFor(rule, true))} ${badge(list.length)}</div>
          ${capped(list.map((finding) => findingRow(finding, false, newTag(finding, added), isWarning(finding))))}`,
      )
      .join('\n          ')
    return group(index === 0, page, onPage(page).length, body, dotFor(onPage(page)))
  })
  if (clean.length > 0)
    items.push(group(false, COPY.groupCleanPages(source), clean.length, numbered(clean), 'green'))
  if (empty.length > 0)
    items.push(
      group(false, COPY.groupUncheckedPages(source), empty.length, numbered(empty), 'muted'),
    )
  return items
}

function ruleRow(result: RuleResult): string {
  const name = holdsFor(result.rule, true)
  const checked = result.checked ?? []
  if (checked.length === 0) {
    const summary = result.summary ? `\n            <span>${escapeHtml(result.summary)}</span>` : ''
    return `<div class="report-line">
            <strong>${escapeHtml(name)}</strong>${summary}
          </div>`
  }
  const rows = checked.map((item) => {
    const detail = item.detail ? `\n            <span>${escapeHtml(item.detail)}</span>` : ''
    return `<div class="report-line">
            <strong>${escapeHtml(item.what)}</strong>${detail}
            <span class="report-where">${escapeHtml(item.where)}</span>
          </div>`
  })
  return `<div class="report-sub">${escapeHtml(name)} ${badge(checked.length)}</div>
          ${capped(rows)}`
}

/** The words for what this report checked. A Figma file arrives through a connector, so it is told apart by its address. */
function sourceOf(report: Report): Source {
  const type = report.target_type ?? 'url'
  if (type === 'mcp' && /figma/i.test(report.target)) return SOURCES.figma!
  if (type === 'url' && (report.pages ?? []).length > 1) return SOURCES.site!
  // A folder the code checks read is a built site FLOWIE served; one only an agent read is a project's source.
  if (type === 'folder' && codeRan(report)) return SOURCES.built!
  if (type === 'files' && (report.pages ?? []).length > 1) return SOURCES.manyFiles!
  return SOURCES[type] ?? SOURCES.url!
}

function section(title: string, tag: string, description: string, items: string[]): string {
  return `<div class="report-section">
      <h2 class="report-h2">${title}</h2>
      ${tag}
    </div>
    <p class="report-desc">${escapeHtml(description)}</p>
    ${items.length ? accordion(items) : ''}`
}

/** Everything code checked. It has the same shape as the AI review section, so the two are easy to tell apart. */
/** A page that was read, with the first screen the browser saw, if it saw one. */
export interface Picture {
  page: string
  /** Read from disk, so there is no browser picture of it. */
  file: boolean
  png?: Buffer
}

/** Each page's picture, captioned with exactly what it is, or why there is none. */
function pictureRows(pictures: Picture[]): string {
  return pictures
    .map(({ page, file, png }) =>
      png
        ? `<figure class="report-picture">
            <img src="data:image/png;base64,${png.toString('base64')}" alt="${escapeHtml(`First screen of ${page}`)}" width="1280" height="800" />
            <figcaption>${escapeHtml(COPY.pictureCaption(page))}</figcaption>
          </figure>`
        : `<div class="report-line"><span>${escapeHtml(file ? COPY.noPictureFile(page) : COPY.noPicture(page))}</span></div>`,
    )
    .join('\n          ')
}

function codeSection(
  report: Report,
  facts: Finding[],
  pages: string[],
  pictures: Picture[],
): string {
  const source = sourceOf(report)
  if (!codeRan(report)) {
    return section(
      COPY.sectionCode,
      `<span class="tag">${COPY.tagNotRun}</span>`,
      COPY.descCodeNotRun(source),
      [],
    )
  }
  const ran = (report.checks ?? []).filter((result) => result.status !== 'not-checked')
  const passed = ran.filter((result) => result.status === 'passed')
  const nothing = ran.filter((result) => result.status === 'nothing-to-check')
  const added: Marks = {
    added: new Set(report.since?.added ?? []),
    changed: new Set(report.since?.changed ?? []),
  }
  const items =
    pages.length > 1
      ? pageItems(facts, pages, source, added, report.unchecked ?? [])
      : problemItems(facts, true, added)
  const fixed = report.since?.fixed ?? []
  if (fixed.length)
    items.push(
      group(
        false,
        COPY.groupFixed,
        fixed.length,
        capped(
          fixed.map(
            (finding) => `<div class="report-line">
            <strong>${escapeHtml(finding.defect)}</strong>
            <span class="report-where">${escapeHtml(finding.location)}</span>
          </div>`,
          ),
        ),
        'green',
      ),
    )
  if (passed.length)
    items.push(
      group(
        false,
        COPY.groupPassed,
        passed.length,
        passed.map(ruleRow).join('\n          '),
        'green',
      ),
    )
  if (nothing.length)
    items.push(
      group(false, COPY.groupNothing, nothing.length, capped(nothing.map(ruleRow)), 'muted'),
    )
  // In a run with both, the AI review's "What was read" covers the whole run.
  if (report.coverage && !modelRan(report))
    items.push(
      group(
        onlyText(report),
        COPY.groupRead,
        undefined,
        `${onlyText(report) ? `<div class="report-line"><span>${escapeHtml(COPY.onlyText)}</span></div>\n          ` : ''}<div class="report-line"><span>${escapeHtml(report.coverage)}</span></div>`,
        'muted',
      ),
    )
  if (pictures.length)
    items.push(group(true, COPY.groupSeen, undefined, pictureRows(pictures), 'muted'))
  return section(
    COPY.sectionCode,
    `<span class="tag tag-success">${COPY.tagCode}</span>`,
    COPY.descCode(ran.length),
    items,
  )
}

/** Everything a model reviewed, or which rules are waiting for it when it was not run. */
/**
 * The command that adds a review, for a report page made without one from its run (`flowie-check
 * report`): the target as the report names it, unless it names several places, which no command takes.
 */
const reviewFor = (report: Report) =>
  COPY.reviewCommand(report.target.includes(', ') ? COPY.yourPages : report.target)

function aiSection(
  report: Report,
  facts: Finding[],
  review: Finding[],
  command = reviewFor(report),
): string {
  const descAi = COPY.descAi(sourceOf(report))
  const modelRun = modelRan(report)
  if (!modelRun) {
    const checks = report.checks ?? []
    const known = new Set(checks.map((result) => result.rule))
    const waiting = [
      ...checks.filter((result) => result.status === 'not-checked').map((result) => result.rule),
      ...RULES.filter((rule) => !known.has(rule.name)).map((rule) => rule.name),
    ].map((name) => holdsFor(name, false))
    if (waiting.length === 0) return ''
    const body = `<div class="report-line">
            <span>${escapeHtml(COPY.aiNotRun(waiting.length))}</span>
            ${numbered(waiting)}
          </div>
          <div class="report-line">
            <span>${onlySignIn(report) ? COPY.signInHint : COPY.toRun}</span>
            <code class="report-code">${escapeHtml(onlySignIn(report) ? COPY.signInCommand : command)}</code>
          </div>`
    return section(COPY.sectionAi, `<span class="tag">${COPY.tagNotRun}</span>`, descAi, [
      group(true, COPY.groupAiRules, waiting.length, body, 'muted'),
    ])
  }
  const items = problemItems(facts, false)
  if (review.length) {
    const rows = review.map((finding) => {
      const candidate = finding.invariant.startsWith('candidate:')
      const tag = candidate
        ? `<span class="tag tag-info">${COPY.candidate}: ${escapeHtml(named(finding))}</span> `
        : `<span class="tag">${COPY.opinion}: ${escapeHtml(named(finding))}</span> `
      return findingRow(finding, true, tag)
    })
    items.push(group(false, COPY.groupReview, review.length, capped(rows), 'muted'))
  }
  if (report.verified_clean?.length)
    items.push(
      group(
        false,
        COPY.groupClean,
        report.verified_clean.length,
        numbered(report.verified_clean),
        'green',
      ),
    )
  if (report.contract?.length)
    items.push(
      group(
        false,
        COPY.groupKeep,
        report.contract.length,
        `<div class="report-line"><span>${escapeHtml(COPY.keepIntro)}</span></div>
          ${numbered(report.contract)}`,
        'muted',
      ),
    )
  if (report.coverage)
    items.push(
      group(
        false,
        COPY.groupRead,
        undefined,
        `<div class="report-line"><span>${escapeHtml(report.coverage)}</span></div>`,
        'muted',
      ),
    )
  // The answer an agent gave is only as good as its shape: code checks that shape and the page says how it went.
  const conforms = conform(report).problems.length === 0
  const checked = conforms
    ? `<span class="tag tag-success">${COPY.tagConforms}</span>`
    : `<span class="tag tag-danger">${COPY.tagNotConforming}</span>`
  return section(
    COPY.sectionAi,
    `<span class="report-tags"><span class="tag tag-warn">${COPY.tagAiRun}</span> ${checked}</span>`,
    descAi,
    items,
  )
}

/** Opens and closes each group, and reveals the rest of a long list. The only script on the page. */
const SCRIPT = `document.querySelectorAll('.accordion-trigger').forEach(function (trigger) {
  trigger.addEventListener('click', function () {
    var item = trigger.closest('.accordion-item');
    var open = item.getAttribute('data-state') !== 'open';
    item.setAttribute('data-state', open ? 'open' : 'closed');
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
});
document.querySelectorAll('[data-show-all]').forEach(function (button) {
  button.addEventListener('click', function () {
    var row = button.closest('[data-more-row]');
    var scope = row.parentElement;
    scope.querySelectorAll(':scope > [data-more], :scope > ol > [data-more]').forEach(function (more) {
      more.removeAttribute('hidden');
    });
    row.remove();
  });
});`

/**
 * What the report page may load and run, said in the page itself. Nothing from the internet: its fonts
 * and styles are inside it, and the one script allowed is its own, named by its fingerprint. A report
 * already shows every word from a page as text, never as markup; this is a second wall behind that.
 */
const POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  'font-src data:',
  'img-src data:',
  `script-src 'sha256-${createHash('sha256').update(`\n${SCRIPT}\n`).digest('base64')}'`,
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** One line under the verdict when an earlier run of the same target was found. */
function sinceLine(report: Report): string {
  const since = report.since
  if (!since) return ''
  const text = COPY.since(
    formatDate(since.previous),
    since.fixed.length,
    since.added.length,
    nowChanged(report),
    since.still,
  )
  const checker = since.checker ? ` ${COPY.sinceChecker(since.checker.from, since.checker.to)}` : ''
  return `    <p class="report-since">${escapeHtml(text + checker)}</p>\n`
}

/** `review` is the command that adds a review to this run, as the person can copy it. */
export function renderReport(
  report: Report,
  options: { review?: string; pictures?: Picture[] } = {},
): string {
  const deterministic = report.findings.filter((finding) => finding.kind === 'deterministic')
  const facts = deterministic.filter((finding) => foundBy(report, finding) === 'code')
  const aiFacts = deterministic.filter((finding) => foundBy(report, finding) === 'model')
  const review = report.findings.filter((finding) => finding.kind !== 'deterministic')
  const pages = report.pages ?? []
  const manyPages = pages.length > 1
  const source = sourceOf(report)

  const warnings = facts.filter(isWarning).length
  const errors = facts.length - warnings
  const failed = errors > 0
  let verdict: string
  let tone: 'danger' | 'success' | 'warn' | 'info'
  if (!codeRan(report)) {
    verdict = aiFacts.length ? COPY.aiProblems(aiFacts.length) : COPY.aiNoProblems
    tone = 'warn'
  } else if (modelRan(report)) {
    // Both ran. Code decides pass or fail; an AI problem on its own is a warning, never a fail.
    verdict = COPY.bothVerdict(errors, warnings, aiFacts.length)
    tone = failed ? 'danger' : warnings || aiFacts.length ? 'warn' : 'success'
  } else if (facts.length && (failed || !nothingChecked(report))) {
    tone = failed ? 'danger' : 'warn'
    verdict = manyPages
      ? COPY.problemsOnPages(
          facts.length,
          new Set(facts.map((finding) => finding.page)).size,
          pages.length,
          source,
        )
      : COPY.codeFound(errors, warnings)
  } else if (nothingChecked(report)) {
    // Nothing looked at is not the same as nothing wrong, and warnings elsewhere do not make it a pass.
    const unchecked = report.unchecked?.length ?? 0
    verdict = unchecked ? COPY.nothingOnSome(unchecked, pages.length, source) : COPY.nothingToCheck
    tone = 'info'
  } else if (onlySignIn(report)) {
    // A clean sign-in page says nothing about the app behind it, so the headline says what it covers.
    verdict = COPY.verdictSignInOnly
    tone = 'info'
  } else {
    verdict = COPY.noProblems
    tone = 'success'
  }

  const meta = [
    `${source.label}: ${escapeHtml(displayTarget(report.target))}`,
    manyPages ? COPY.count(pages.length, source) : '',
    `<time datetime="${escapeHtml(report.timestamp)}">${escapeHtml(formatDate(report.timestamp))}</time>`,
    escapeHtml(COPY.rulesVersion(report.script_version)),
    `<a href="${COPY.rulesUrl}">${COPY.rulesLink}</a>`,
  ]
    .filter(Boolean)
    .join(' · ')

  const css = [
    'vendor/tiny-wire/tokens.css',
    'vendor/tiny-wire/base.css',
    'vendor/tiny-wire/components.css',
    'assets/report.css',
  ]
    .map(asset)
    .join('\n')
  const fonts = fontFaces()

  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${POLICY}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${COPY.title} · ${escapeHtml(displayTarget(report.target))}</title>
<style>
${fonts}
${css}
</style>
</head>
<body>
<main class="report-page">
    <div class="report-head">
      <h1 class="report-title">${COPY.title}</h1>
      <span class="report-tagline">${COPY.tagline}</span>
      <span class="report-meta">${meta}</span>
    </div>

    <div class="banner banner-${tone}">
      <span class="banner-dot" style="animation: none;"></span>
      <span style="font-weight: var(--weight-semibold);">${escapeHtml(verdict)}</span>
    </div>

${sinceLine(report)}
    ${codeSection(report, facts, pages, options.pictures ?? [])}

    ${aiSection(report, aiFacts, review, options.review)}

    <p class="report-credit">${COPY.creditReport} <a href="${COPY.repoUrl}">${COPY.repoLabel}</a> · ${COPY.creditBuilt} <a href="${COPY.tinyWireUrl}">${COPY.tinyWire}</a></p>
    <div class="separator"></div>
    <footer class="brand-foot">
      <a class="mark-home" href="${COPY.brandUrl}" aria-label="${escapeHtml(COPY.brandLabel)}">${COPY.brandMark}</a>
      <span class="sign">${COPY.brandSign}</span>
      <span class="love"><span class="heart" aria-label="${COPY.brandHeartLabel}">♥</span> ${escapeHtml(yearOf(report.timestamp))}</span>
    </footer>
</main>
<script>
${SCRIPT}
</script>
</body>
</html>
`
}
