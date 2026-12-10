// Every fixed line of text on the report page, in one place, so the words can be edited without touching the layout.
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

/** The words for what was checked, so the report never calls a screenshot or a Figma file a "page". */
export interface Source {
  /** Label in the header: "Page", "Screenshot", "Figma file". */
  label: string
  a: string
  the: string
  many: string
  Many: string
  /** Whether the code checks can read this kind of source at all. */
  codeReads: boolean
}
const source = (label: string, name: string, many: string, codeReads: boolean): Source => ({
  label,
  a: `a ${name}`,
  the: `the ${name}`,
  many,
  Many: many.charAt(0).toUpperCase() + many.slice(1),
  codeReads,
})
export const SOURCES: Record<string, Source> = {
  url: source('Page', 'page', 'pages', true),
  site: source('Site', 'site', 'pages', true),
  folder: source('Folder', 'folder', 'files', true),
  built: source('Built site', 'built site', 'pages', true),
  files: source('File', 'file', 'files', true),
  manyFiles: source('Files', 'files', 'files', true),
  screenshot: source('Screenshot', 'screenshot', 'screenshots', false),
  figma: source('Figma file', 'Figma file', 'frames', false),
  mcp: source('Design file', 'design file', 'frames', false),
  prose: source('Description', 'description', 'descriptions', false),
}

/** "3 problems (2 errors, 1 warning)", as ESLint says it; just "2 problems" when none is a warning. */
function codeFound(errors: number, warnings: number): string {
  if (errors + warnings === 0) return 'No problems'
  if (warnings === 0) return plural(errors, '1 problem', `${errors} problems`)
  if (errors === 0) return plural(warnings, '1 warning', `${warnings} warnings`)
  return `${errors + warnings} problems (${plural(errors, '1 error', `${errors} errors`)}, ${plural(warnings, '1 warning', `${warnings} warnings`)})`
}

export const COPY = {
  title: 'FLOWIE report',
  tagline:
    'Checks your UX reliably with agent insight on app experience, derived from human-factors research.',
  rulesVersion: (version: string) => `rules v${version}`,
  rulesLink: 'What each rule means',
  rulesUrl: 'https://github.com/LinzLos/FLOWIE/blob/main/RULES.md',
  count: (count: number, source: Source) => `${count} ${source.many}`,

  problems: (count: number) => plural(count, '1 problem', `${count} problems`),
  noProblems: 'No problems',
  codeFound,
  warnings: (count: number) => plural(count, '1 warning', `${count} warnings`),
  tagWarning: 'Warning',
  nothingToCheck: 'Nothing to check',
  nothingOnSome: (unchecked: number, pages: number, source: Source) =>
    `Nothing to check on ${unchecked} of ${pages} ${source.many}`,
  groupUncheckedPages: (source: Source) => `${source.Many} with nothing to check`,
  since: (when: string, fixed: number, added: number, changed: string[], still: number) =>
    `Since the last run (${when}): ${[`${fixed} fixed`, `${added} new`, ...changed, `${still} still open`].join(' · ')}.`,
  sinceShort: (fixed: number, added: number, changed: string[], still: number) =>
    `Since last run: ${[`${fixed} fixed`, `${added} new`, ...changed, `${still} still open`].join(' · ')}`,
  /** "1 now an error", "2 now warnings": the findings whose standing changed, counted each way. Empty when none did. */
  nowChanged: (errors: number, warnings: number) => [
    ...(errors ? [`${errors} now ${plural(errors, 'an error', 'errors')}`] : []),
    ...(warnings ? [`${warnings} now ${plural(warnings, 'a warning', 'warnings')}`] : []),
  ],
  tagNowError: 'Now an error',
  tagNowWarning: 'Now a warning',
  sinceChecker: (from: string, to: string) =>
    `FLOWIE itself changed since then (${from} to ${to}), so a difference may come from FLOWIE, not the page.`,
  groupFixed: 'Fixed since the last run',
  tagNew: 'New',
  notAPass:
    'Nothing was checked, so this is not a pass. If the page really has nothing to check, add --allow-empty.',
  problemsOnPages: (problems: number, withProblems: number, pages: number, source: Source) =>
    `${plural(problems, '1 problem', `${problems} problems`)} on ${withProblems} of ${pages} ${source.many}`,
  aiProblems: (count: number) =>
    `AI review found ${plural(count, '1 problem', `${count} problems`)}`,
  aiNoProblems: 'AI review found no problems',
  bothVerdict: (errors: number, warnings: number, ai: number) =>
    `Code checks: ${codeFound(errors, warnings).toLowerCase()} · AI review: ${ai === 0 ? 'no problems' : plural(ai, '1 problem', `${ai} problems`)}`,

  sectionCode: 'Code checks',
  sectionAi: 'AI review',
  tagCode: 'No model used',
  tagAiRun: 'Run by a model',
  tagNotRun: 'Not run',
  descCode: (count: number) =>
    `${plural(count, '1 rule', `${count} rules`)}, checked by code. These decide pass or fail.`,
  descCodeNotRun: (source: Source) =>
    source.codeReads
      ? 'Not run. Only the AI review ran this time.'
      : `Code can't read ${source.a}, so only the AI review ran.`,
  descAi: (source: Source) =>
    `An AI agent reads ${source.the}. Its results can change between runs, so they never count as pass or fail.`,

  groupPassed: 'Passed',
  groupNothing: 'Nothing to check',
  groupCleanPages: (source: Source) => `${source.Many} with no problems`,
  groupAiRules: 'Rules that need an AI agent',
  groupReview: 'Candidates and opinions',
  groupClean: 'Checked and fine',
  groupKeep: 'Rules this flow must keep',
  groupRead: 'What was read',
  groupSeen: 'What the browser saw',
  pictureCaption: (page: string) =>
    `${page} · The first screen only, 1280 × 800, as FLOWIE's browser opened it. The code checks read the whole page, not only this view.`,
  noPictureFile: (page: string) =>
    `${page} · No picture: an HTML file is read as written, without a browser, so a picture could show something the checks did not read.`,
  noPicture: (page: string) =>
    `${page} · No picture: the browser could not take one. The page was checked all the same.`,

  fix: 'Suggested fix:',
  unverified: 'Not verified',
  candidate: 'Candidate',
  opinion: 'Opinion',

  showing: (shown: number, total: number) => `Showing ${shown} of ${total}.`,
  showAll: (total: number) => `Show all ${total}`,

  aiNotRun: (count: number) =>
    plural(
      count,
      'The AI review was not run, so this rule was not checked:',
      'The AI review was not run, so these rules were not checked:',
    ),
  toRun: 'To run the AI review:',
  yourPages: '<the pages you checked>',
  reviewCommand: (target: string) =>
    ['npx flowie-check', target, '--review'].filter(Boolean).join(' '),
  terminalWaiting: (count: number) =>
    `${plural(count, '1 rule needs', `${count} rules need`)} an AI agent. To include ${plural(count, 'it', 'them')}:`,
  tagConforms: 'Answer checked by code',
  tagNotConforming: 'Answer failed the code check',

  // What the terminal says about the AI review.
  sending: (tokens: number, command: string) =>
    `Asking your agent: ${command} · about ${Math.max(1, Math.round(tokens / 1000))}k tokens, billed by your agent`,
  promptCut: (limit: number) =>
    `The page was too long to send to the AI whole, so it saw only the first ${limit.toLocaleString('en-US')} characters, without scripts and styles. The code checks read all of it.`,
  waiting: 'Waiting for your agent…',
  // Shown under the counter while the agent works, one every 10 seconds, so a long wait does not look stuck.
  waitingLines: [
    'Reading your page the way a new visitor would.',
    'Looking for dead ends.',
    'Does every label go where it says? Checking.',
    'Good reviews take a minute.',
  ],
  doneIn: (seconds: number) => `done in ${seconds}s.`,
  agentStopped: 'stopped.',
  agentLastLines: 'The last lines it printed:',
  agentLog: (path: string) => `Everything it printed: ${path}`,
  // Said first, before the code checks, when an AI is asked for and none is named. Names no AI tool.
  aiLabel: (mode: string) =>
    ({ review: 'AI review', verify: 'AI verify', map: 'AI map' })[mode] ?? 'AI review',
  needsAnAi: (label: string) => `${label}: FLOWIE needs an AI to ask`,
  needsAnAiWhy: [
    'FLOWIE has no AI of its own. It asks one you already use in your',
    'terminal. Tell it which, by the command that starts it:',
  ],
  thisRun: 'This run only',
  everyRun: 'Every run',
  everyRunHow: (line: string) => `add  ${line}  to ~/.zshrc (or ~/.bashrc)`,
  whichCommand: 'Which command? Examples for common AI tools:',
  examplesLink: 'github.com/LinzLos/FLOWIE#add-your-ai-agents-review',
  noAiAtAll: 'No AI in your terminal? Paste the saved prompt into any AI chat:',
  thenAnswer: 'then save its answer to a file and run:',
  codeRunsAnyway: 'The code checks run either way.',
  // Said instead when an AI agent started FLOWIE (it set AI_AGENT): it can answer the prompt itself.
  insideAnAgent: (label: string) => `${label}: you're running FLOWIE inside an AI agent`,
  answerItYourself: 'You can answer the prompt yourself:',
  stepRead: 'Read',
  stepSave: 'Save your answer to a file',
  stepRun: 'Run',
  // The short reminder at the end; the full note is at the top.
  notRun: (label: string) => `${label}: not run, no AI was named (see the note at the top).`,
  reviewFailed: (why: string) => `The AI review did not run. ${why}`,
  reviewRejected: (count: number) =>
    `The agent's answer did not pass the contract check (${plural(count, '1 problem', `${count} problems`)}), so it is not in the report:`,
  answerSaved: (path: string) => `The answer as it came back: ${path}`,
  codeStands: 'The code checks above are not affected.',
  codeDecides: 'decides pass or fail',
  aiNeverDecides: 'never decides pass or fail',
  tallyRules: 'Rules:',
  tallyLeftToAi: 'left to AI',
  terminalProblemsOn: (problems: number, withProblems: number, pages: number) =>
    `${plural(problems, '1 problem', `${problems} problems`)} on ${withProblems} of ${pages} pages`,
  opinionsInReport: (count: number) =>
    `${plural(count, '1 opinion or candidate', `${count} opinions and candidates`)}, in the report`,
  aiBy: (ran?: { agent: string; seconds: number }) =>
    `${ran ? `By ${ran.agent} in ${ran.seconds}s` : 'From a pasted answer'} · answer checked by code`,
  verdictFailed: (errors: number, warnings: number) =>
    `Failed: code found ${plural(errors, '1 error', `${errors} errors`)}${warnings ? ` and ${plural(warnings, '1 warning', `${warnings} warnings`)}` : ''}`,
  verdictPassed: 'Passed: code found no problems',
  codePassed: 'Code passed',
  aiToReview: (count: number, passes: boolean) =>
    `${plural(count, '1 AI finding', `${count} AI findings`)} to review${passes ? (count === 1 ? " (it doesn't block the merge)" : " (they don't block the merge)") : ''}`,
  // A sign-in page: what is behind it was not read, so the pass is named for what it covers.
  verdictSignInOnly: 'Passed, but only a sign-in page was read',
  signInNotice: (signIn: number, pages: number) =>
    pages <= 1
      ? 'This is a sign-in page. FLOWIE read this page only, not what is behind the sign-in.'
      : `${signIn} of ${pages} pages are sign-in pages. FLOWIE read those pages only, not what is behind the sign-in.`,
  onlyText: 'Only the text was checked: no menus, links or headings here.',
  signInHint:
    'To review the screens behind it, point the AI review at the folder with their code (src, app, pages…), using an AI that can read files (see the README):',
  signInCommand: 'npx flowie-check <folder> --review',
  verdictPassedWarnings: (warnings: number) =>
    `Passed with ${plural(warnings, '1 warning', `${warnings} warnings`)}`,
  verdictStrict: (warnings: number) =>
    `Failed: ${plural(warnings, '1 warning', `${warnings} warnings`)}, and --strict makes warnings fail`,
  tallyWarnings: 'with warnings',
  warningMark: '(warning)',
  verdictEmptyAllowed: 'Nothing to check, which --allow-empty accepts',
  verdictAiOnly: 'AI review only: it never decides pass or fail',
  reportAt: 'Report:',
  verified: (fixed: number, asked: number) =>
    `Verify: ${fixed} of ${asked} fixed · ${asked - fixed} still there`,
  noEarlierReview: (target: string) =>
    `No earlier AI review of ${target} is saved here, so there is nothing to verify. Run it with --review first.`,
  nothingToVerify: 'The last AI review found no problems, so there is nothing to verify.',
  validOk: 'follows the contract',
  validProblems: (count: number) =>
    `${plural(count, '1 problem', `${count} problems`)} against the contract`,
  validNone: 'no FLOWIE report found',
  validFindings: (count: number) => plural(count, '1 finding', `${count} findings`),
  mapSaved: (path: string) => `Map saved: ${path}`,
  mapRejected: (missing: string[]) =>
    `The agent's answer is missing ${plural(missing.length, 'a heading', 'headings')} a map must have: ${missing.join(', ')}.`,
  nothingAt: (path: string) => `Nothing at ${path}.`,
  isAFile: (path: string) => `${path} is a file, not a folder. Name a folder with --out.`,
  isAFolder: (path?: string) => `${path ?? 'What you named'} is a folder, not a file. Name a file.`,
  noPermission: (path: string) =>
    `FLOWIE has no permission to use ${path}, so nothing was checked.`,
  unexpected: (message: string) =>
    `FLOWIE hit a problem of its own, so nothing was checked: ${message}\nPlease report it: https://github.com/LinzLos/FLOWIE/issues`,
  builtFound: (folder: string) => `Checking the built site in ${folder}/`,
  manyBuilt: (folders: string[], example: string) => {
    const named = folders.map((folder) => `${folder}/`)
    const list = `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`
    return `Found ${list}. Name the one to check: ${example}\n  FLOWIE does not guess, since one may be left over from an older build. Nothing was checked.`
  },
  noBuilt: (folders: string[]) =>
    `No built site in ${folders.map((folder) => `${folder}/`).join(', ')}. Build your site first, or name what to check: flowie-check page.html. All the ways: flowie-check --help`,
  linkedFolder: (folder: string) =>
    `${folder} is a link to another place, so FLOWIE will not write into it. Remove the link, or name another folder with --out.`,
  needsReview: (target: string) =>
    `${target} is not an HTML file or a URL, so the code checks cannot read it. An AI agent can: add --review.`,

  keepIntro: 'Written by the model for this flow. If the flow changes, these must still hold.',

  creditReport: 'Report by',
  repoLabel: 'FLOWIE on GitHub',
  repoUrl: 'https://github.com/LinzLos/FLOWIE',
  creditBuilt: 'Built with',
  tinyWire: 'Tiny Wire',
  tinyWireUrl: 'https://linzlos.github.io/tiny-wire/',

  brandMark: 'ZUNIGO',
  brandUrl: 'https://zunigo.net',
  brandLabel: "Zunigo, Lindsay Zuñiga's portfolio",
  brandSign: 'Ship fast, laugh last.',
  brandHeartLabel: 'made with love',
}
