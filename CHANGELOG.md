# Changelog

All notable changes to FLOWIE are documented here. Plain version numbers
track the script in `scripts/versions/`; `manifest.json` always points at the
current release. The `flowie-check` command-line tool has its own numbers,
tagged `flowie-check-v…`.

## Unreleased

- `AI_AGENT` (or `AGENT`) set to `0`, `false`, `no` or `off` now means no
  agent is running FLOWIE, as the `AI_AGENT` proposal says. Before, any value
  counted as an agent. It only changes which message `--review` shows when no
  AI is named.
- The README opens on the FLOWIE mark and its tagline, "Catch the flow bugs
  agents ship.", as one banner (`docs/banner.webp`): it writes itself in once
  and holds. With reduced motion on, it is a still (`docs/banner.png`). The
  tagline is in the picture's alt text. The banner replaces the old title and
  subhead; the report keeps its own line.

## flowie-check [0.2.1] — 2026-12-10

- `rendered-value` now catches the miss it was made for: a raw translation
  key on screen (`invite.toast.success`). A key is three or more parts joined
  by dots, each starting with a letter, in a short piece of text, not ending
  in a file type or web domain. Web addresses, file names, versions and
  emails are left alone; a two-part key is not caught. 0.2.0 shipped the rule
  without catching it. Regression case `011-raw-translation-key` holds it.
- The family sweep: `rendered-value` also catches the rest of the leaks
  agreed in the 2026-12-10 audit and their siblings: template tags
  `${name}`, `{name}`, `{0}`, `%s`, `%d` and `%@`, and placeholder copy
  (Lorem ipsum; `TODO`, `FIXME` in capitals), in text of any length.
  Percentages, prices, "to-do" and `TBD` are left alone: `TBD` can be the
  real value, a date not yet set. Regression case
  `012-placeholder-leaks` holds them.
- Script v2.12: `rendered-value` names its whole family, matching the code
  checks. The script and the code now move in lockstep: what
  `rendered-value` catches is one list in its check (`FAMILY`), which the
  check runs from and `src/report/rules.ts` reads, and `npm run check`
  fails if the current script doesn't name every item. A release that changes what code catches ships a
  matching script version with it.
- Every case now says what motivated it (`Motivated by:`). When the miss is
  text that reached a screen, a case must hold it and a code rule must catch
  it there, or `npm run check` fails. A rule can no longer ship without
  catching its own miss.

## flowie-check [0.2.0] — 2026-12-10

- A seventh code rule, `rendered-value`: every value on screen is a real
  value, never the code's word for a missing one. `undefined`, `NaN`,
  `[object Object]`, `Invalid Date` in a short piece of text, `null` as a
  whole piece of text, and an unfilled template tag such as `{{name}}` are
  errors, each placed by its element and line. Text inside `<code>` and
  `<pre>` is left alone, so a page about code passes. Regression case
  `010-rendered-value` defends it; script v2.11 names it. The first rule
  through the miss routine: a raw translation key reached the screen in a
  real app, and nothing caught it.
- A page that is only words now passes (its text was checked) and says so:
  "Only the text was checked: no menus, links or headings here." It used to
  be "nothing to check" and exit 2. A page with nothing readable at all is
  still nothing to check.
- The README says what FLOWIE is in three lines (code checks what we know
  to look for; your AI covers what we don't know yet; every miss becomes a
  test, and then a rule) and how it grows, from a miss to a case to a rule.
  The npm description carries the first two lines.
- The sign-in hint says which folder to point the AI review at (the one with
  the screens' code: `src`, `app`, `pages`…) and that the AI must be able to
  read files; the README no longer shows `src/` as if it were a rule.

## flowie-check [0.1.5] — 2026-12-07

- A sign-in page is known by its form, not only by a password field. An app
  that signs in with an emailed code or a one-time code got a plain "Passed"
  on its sign-in page, as if the whole app had been checked. FLOWIE now also
  knows a sign-in by a one-time-code field, or by an email or username field
  whose button or page heading says sign in or log in, and says only the
  sign-in page was read. A newsletter box is not mistaken for one. A sign-in
  that is only a button ("Continue with Google"), or worded in another
  language, is still not seen; `RULES.md` says so.
- The report page shows what the browser saw: the first screen of each page
  read in a browser (a built site or a live address), 1280 × 800, with a
  caption saying that's all it is. An HTML file read from disk has no
  picture, and the report says why. The picture is only on the report page,
  never in `report.json` or the run history. The browser now reads every
  page in a window of that size, so the checks and the picture see the same
  layout.

## flowie-check [0.1.4] — 2026-12-06

Fixes from a file-by-file walkthrough of the code, with every rule's edge
cases tried on real pages.

- The terminal no longer cuts a problem at a full stop inside quoted page
  text. `"Inflow vs. Outflow" shows them as Outflow, Inflow` printed as
  `"Inflow vs`, and a heading "1. Profile" as "1". The report page was
  right; only the terminal line was cut.
- Fewer false warnings on labels, each of which `--strict` would have
  failed:
  - text inside a `hidden` element (`Billing<span hidden> (new)</span>`)
    is no longer read as part of a label;
  - an icon's `<title>` and `<desc>` are no longer read as part of a
    label; text a chart draws in SVG still counts;
  - a number on one side only ("1. Profile", "Inbox 3") is ignored; two
    different numbers ("Top 10", "Top 5") still differ;
  - an icon marked `aria-hidden="true"` (an icon font's "person") is left
    out of a link's or heading's label. An unhidden icon is still
    flagged, since a screen reader reads it aloud.
- With nothing named and two built sites (`dist/` and `build/`), FLOWIE
  names both and checks neither, instead of checking `dist/` without a
  word: a site left over from an older build could pass. Exit 2.
- The last line names what an AI review found: `✓ Code passed · 3 AI
  findings to review (they don't block the merge)`. The exit code is
  unchanged: what an AI finds still never decides pass or fail.
- The system's own messages are said in FLOWIE's words: "Nothing at
  nope.json." instead of `ENOENT: no such file or directory`, and
  "page.html is a file, not a folder" instead of `EEXIST … mkdir`. A
  problem FLOWIE did not expect says so, says nothing was checked, and
  says where to report it.
- An empty option (`--out=`) is a mistake. `--out=` used to write the
  report into the folder the command ran in.
- `--lens` goes with `--review` only; `verify` and `map` took it and
  ignored it. The README now says what each lens asks.
- Brave is looked for on Linux and Windows, and Chromium on Windows, as
  the "no browser" message already promised.
- The npm package ships only the review scripts the tool reads (61 files,
  523 kB unpacked, from 66 and 626 kB); the copies for pasting into an AI
  chat stay in the repo.
- flowie-check is published from GitHub Actions instead of from a laptop,
  with two approvals by a person: the run in GitHub, then the staged
  version on npm with a two-factor code. npm shows where each version was
  built (a provenance statement), and no npm token exists to leak.

## flowie-check [0.1.3] — 2026-12-06

- Page text can no longer start a line of its own in the terminal or a
  build log. A line break hidden in a link's address or label printed as
  a new line, which in GitHub Actions can be a command such as
  `::warning::`. Page text is now printed on one line, without line
  breaks or bidirectional controls.
- A page can no longer pose as FLOWIE's own review script in the AI
  prompt. The markers around the script and the report contract were
  fixed text a page could copy; they now carry the same fingerprint as
  the page's markers, which no page can hold.
- An AI answer with a number or a list where words belong is turned away
  by the contract check, as the contract says. It used to crash the
  summary and end with exit 2, even on a page the code checks passed.
- A named page of a built site is that page, never the home page in its
  place. `dist/ /about` found only `about/index.html`; a site that writes
  `about.html` (Next.js does by default) got its home page checked under
  the name /about, and a false pass. Pages are now found the way hosts
  find them: the file, the folder's index.html, the same name with
  `.html`, and only then the app's index.html, which the run then says.
  A named page that isn't there is said, and nothing is checked. A folder
  page asked for without its "/" (`/settings`) is visited with it, so its
  own links and styles load.
- A run that checked nothing on one of its pages no longer says "Passed
  with 1 warning" while exiting 2. The terminal and the report page now
  say nothing was checked there, matching the exit code; with
  `--allow-empty` the run passes and says so.
- Every rule reads an in-page link the same way. A menu's "Top" link, or
  an entry that goes to an old-style `<a name>` marker, was an error
  ("has no section"); it now counts as somewhere to go. A link whose name
  is encoded (`#caf%C3%A9`) finds its section. A link to a form field's
  name (`#email` with only `<input name="email">`) is now reported, as a
  browser does not scroll there.
- A long page of plain words no longer stalls a run. The search for a
  printed formula ("Net = In − Out") slowed sharply with text length: a
  page of 60,000 characters took ten seconds, and longer ones minutes.
  It now looks only near each "=", and that page takes a moment.
- A page too long to send to the AI whole is cut, and both the AI and you
  are told. Above 150,000 characters the review used to tell the AI to
  "open it yourself", which the read-only commands FLOWIE suggests cannot
  do. Scripts and styles are left out first, then the page is cut; the
  code checks still read all of it.
- Run history keeps the last 50 runs of each page, instead of every run
  for good (a cached `.flowie/` in CI grew with every push, and every run
  read all of it). Each run reads only its own page's runs. A saved run
  that was edited or damaged is skipped: it could end a later run.
- `verify` asks about the latest review, never one dated in the future (a
  clock set wrong, or a file put there), as the run history already did.
- A design file's address (Figma) is kept as typed. It was read as a file
  path and became `https:/www.figma.com/…` in the prompt, the report and
  the history.
- A command FLOWIE suggests works when copied. The report page joined
  several files with a comma (`a.html, b.html --review`); every suggested
  command dropped `--out`, so `verify` and `--answer` could not find the
  earlier run, and `--lens`. Each now names every page as typed, keeps
  both flags, and quotes a path with a space in it.
- A page with a huge number of problems fails, instead of crashing. Above
  about 120,000 findings the run ended with an error (exit 2) instead of
  failing (exit 1). 200,000 broken links now fail in about 3 seconds.
- A "★" link that opens a "★" heading matches. Labels and headings made
  only of symbols have no words to compare, and were reported as
  different; their symbols are now compared.
- A breadcrumb's current-page item written as a link with no address is
  now a warning with its own words ("Breadcrumb "Settings" marks the
  current page, but is a link with no address"), not an error. The page
  works; the fix is to show it as plain text. `--strict` still fails it.
- When `FLOWIE_BROWSER` points at a path with no browser, FLOWIE says so
  and names the path. It used to say no browser was found and suggest
  installing one.
- The docs promise only what FLOWIE does. The README said FLOWIE contacts
  only the pages you name; a live page loads whatever it loads, as in any
  browser, so the README now says that, and that a file or a built site
  is read on your machine. The no-AI note names `~/.bashrc` as well as
  `~/.zshrc`.
- Options are read by Node's own parser, so `--out=folder` works as well
  as `--out folder`. Mistakes are said in the same words as before.
- The report page says what it may load and run (a Content Security
  Policy): nothing from the internet, and only its own script, named by
  its fingerprint. A second wall behind showing every word from a page as
  text.
- A test keeps the README's "On every push" snippet and the CI job that
  proves it in step (actions and versions, the cache key, the commands).
  CI runs once per pull request and once for `main`, not twice per push.

## flowie-check [0.1.2] — 2026-12-05

- A sign-in page is said plainly. When the page read asks for a password,
  the run says FLOWIE read the sign-in page only, not what is behind it,
  and points the AI review at the source folder instead. A clean result
  reads "Passed, but only a sign-in page was read", not a plain pass. It
  still exits 0, since the sign-in page may be what you meant to check,
  and a problem on it still fails the run. Reports record it in a new
  optional field, `sign_in`, so the report contract is now 1.3.
- The README says what FLOWIE can read, in one table: a built site in any
  folder, a site running on your machine, an app with a sign-in, a
  screenshot or an idea. "Try it" no longer assumes `npm run build`. It
  says FLOWIE has no account and no tracking, and how to report a false
  alarm or a miss.
- Ways to report what you find: three issue forms (flagged something
  that's fine, missed a real problem, didn't run), a security policy with
  private reporting, a contributing guide, a code of conduct and a pull
  request template. The npm page links to the issues and lists keywords.
- `flowie-check --version` prints the version, for bug reports.
- A mistake (an unknown option, `verify` with no earlier review) is set apart
  and indented like every other message, instead of printed flush left.
  After an agent stops, one blank line comes before the results, not two.
- The old `flowie` agent file (`.claude/agents/flowie.md`) is removed. It ran
  the review before `flowie-check` existed; `flowie-check --review` does that
  now, with any AI agent.

## flowie-check [0.1.1] — 2026-12-02

- The README shows how to run FLOWIE on every push: one GitHub workflow that
  builds the site, keeps `.flowie/` between runs and fails the build on an
  error.
- The report names the time zone of its run ("1:36:52 PM UTC-8"). It
  showed the clock time with no zone, so a report made on a server in UTC
  read hours off to anyone elsewhere.
- With `--review` and no AI named, how to name one is said first, before the
  code checks, and names no AI tool. It came last, after the results, with a
  placeholder to fill in. Run from inside an AI agent that says so (it sets
  the neutral `AI_AGENT`), FLOWIE tells the agent to answer the prompt
  itself.
- While the agent works, a counter and a line that changes every 10 seconds
  show the run is not stuck. In a build log nothing moves: one line, as
  before.
- The README gives the command for common AI tools in their read-only mode
  (Claude Code `claude -p --tools ""`, Codex
  `codex exec --sandbox read-only -`), and the three ways to name it: one
  run, one terminal tab, every run.

## flowie-check [0.1.0] — 2026-12-01

- First release of `flowie-check`: FLOWIE's code checks as a command-line
  tool, with your own AI agent's review as a switch.

- `verify` can no longer hide a code failure. When an earlier finding no
  longer followed the contract (its rule renamed, say), the joined report
  failed its own check and the run stopped with a tool error, so the code
  checks' failure was never shown. The answer is now checked with the
  earlier names put back, and a join that still fails turns away the AI
  half while the code report stands. An agent that stops with an error
  keeps what it answered in the output folder, and a timed-out agent is
  said to maybe still be running. Found by the security review.
- A built site's page can no longer stop a run with the wrong answer. A
  request the local server could not read, or a file it was not allowed to
  read (common after a Docker build), crashed the run with exit 1, "a check
  failed"; it is now answered and the run goes on. A page nested more than
  1,000 elements deep is refused with a reason instead of crashing. The
  offline browser no longer lets a page's own calls (WebRTC) go around the
  proxy, and Ctrl-C no longer leaves the empty browser profile behind.
  Found by the security review.
- Text from outside FLOWIE is handled as data everywhere. Control
  characters in a page, an agent's answer or a saved file are dropped, so a
  label can no longer erase lines or print a fake verdict in the terminal.
  Findings that quote the page now reach the agent inside marked blocks
  too, not only the page itself, and each quote is cut at 300 characters.
  The markers carry the full fingerprint of everything quoted, which no
  page can hold inside itself (8 characters of it could be forged). A saved
  run counts only if it is a plain file that follows the contract, and an
  answer over 4 MB, or one full of stray braces, can no longer keep a run
  busy. Found by the security review.
- FLOWIE never writes through a link. A repo could plant `.flowie/report.json`
  as a link to one of your files, and the next run overwrote that file.
  Every output file is now written beside its old one and renamed into
  place, which replaces a link instead of following it, and an output or
  `runs/` folder that is itself a link is refused. Found by the security
  review.
- A menu order problem keeps its identity when the entry blamed for it
  changes. Which entry code blames can change when an unrelated entry is
  added, which read as one fixed and one new though the order problem was
  the same. Its `key` now names the menu (its name, or its place on the
  page), and a run's moves are matched one for one. Found by the
  architecture review.
- "Since last run" says when a warning has become an error, or the reverse:
  "1 now an error", and the finding is tagged "Now an error". Before, it
  counted as "still open", though the run newly failed. The report's
  `since` carries the ids in `changed`. Found by the architecture review.
- "Since last run" no longer mixes up two pages of one built site. A run of
  one page (`flowie-check dist/ /settings`) was named after the folder
  alone, so a later run of another page (`flowie-check dist/`) was compared
  with it and reported false "fixed" and "new" findings. A one-page run of a
  built site now lists its page, and a run is compared only with an earlier
  run that checked a page in common; `verify` looks up the last review the
  same way. Found by the architecture review.
- An AI agent can no longer fail a run. An agent's answer that said code
  found its findings (`"by": "code"`) was believed when code had not run,
  so the run exited 1. FLOWIE now drops what an agent writes in `by`, as it
  already dropped `key`, and the contract check turns away a report no code
  ran in that says code found something. Found by the architecture review.
- A report carries its fonts (DM Sans, Host Grotesk, and the six letters of
  the ZUNIGO mark in Monofett) inside the file, so it looks the same
  offline and opening one never contacts Google. Tiny Wire's `fonts.css`,
  which loads them from Google, is left out of the report, unedited. A
  report is about 190 KB (was about 85 KB). A test fails if Tiny Wire names
  a font the report does not carry, or if a report loads anything from the
  internet. The fonts' license is `assets/fonts/OFL.txt`.
- The copied Tiny Wire files are proven unedited: `vendor/tiny-wire/SHA256SUMS`
  holds the fingerprints of the release they came from, and `npm run check`
  fails if a file no longer matches. `npm run tiny-wire -- <version>`
  copies a new release from its tag and records its fingerprints in one
  step, and says if its fonts changed.
- `npx flowie-check` with nothing named checks the home page of the built
  site in `dist/`, `build/` or `out/`, whichever it finds first, and says
  which folder it used; `--review`, `verify` and `map` look there too. With
  no built site there, it says what to type and exits 2. `--help` shows the
  usage, as before. The report's tagline now reads "Checks your UX reliably
  with agent insight on app experience, derived from human-factors
  research."
  After a run with nothing named, the hint to add the AI review is just
  `npx flowie-check --review`. A label close to its heading now says "make
  the link (or tab) and the heading say the same thing" (it always said
  "tab", even for a link). The report labels each fix "Suggested fix:"
  (was "Fix:").
- Licenses: the `flowie-check` program is now Apache 2.0, with a `NOTICE`
  file that credits the author and must travel with copies; the critique
  script stays CC BY 4.0, its license moved to `scripts/versions/LICENSE`.
  `package.json` says `Apache-2.0 AND CC-BY-4.0`. The report's portfolio
  label spells the author's name as everywhere else: Zuñiga.
- `count-parity` now also catches a section the menu leaves out: one that sits
  between sections the menu lists, is the same kind of element under the same
  parent, has a heading, is shown, and has no link to it anywhere on the page.
  It is a warning, since leaving a section out is sometimes meant. A hero
  before the first listed section or a closing section after the last is never
  flagged. Run on eight real projects: six menus examined, no false alarms.
  The rule's heading is now "Menu and sections don't match up".
- `RULES.md`, the rules page: what each of the nine rules checks, what it
  applies to, one problem it catches, whether code or the AI review checks
  it, what makes a problem an error or a warning, and its limits. It is made
  by `npm run rules-page` from the rule list, the code checks and the
  critique script, and a test fails if it is out of date. The report's
  "What each rule means" link now opens it.
- Report contract 1.2: a report says what ran (`engine`: code, model or both)
  and a run that used the code checks lists what each rule checked (`checks`).
  A code-only report has no Contract or Verified clean section. Model-run
  reports are unchanged.
- `flowie-check validate <saved-report>...` checks saved reports against the
  contract, including that each rule's status agrees with the findings. It
  replaces `scripts/check_report.py`, which is removed: the tool, the report
  page and this command now share one checker. Before the Python script was
  removed, both were run on 61 saved reports and agreed on every one.
- `flowie-check --review` adds a review by the developer's own AI agent to the
  same report as the code checks. The agent is any command that reads a
  prompt and prints an answer; with none named, the prompt is saved to paste
  into any agent and the answer is handed back with `--answer`. The prompt is
  the script, the report contract and the target, with no vendor's name in
  it. The answer is checked against the contract by code before it is shown,
  and what an agent finds never changes the exit code. `flowie-check verify`
  asks only whether the last review's findings are fixed; `flowie-check map`
  asks only for the shape of a system.
- A finding from the code checks carries a `key`: what it is about, made
  from the facts the rule found and not from its sentence. Findings are
  matched between runs by page, rule and key, so rewording a message never
  makes an old finding look new. A report records the version of the tool
  that made it (`tool_version`), and a comparison across two versions says
  so. One file typed two ways (`x.html`, `./x.html`) is one page with one
  history. The contract's example report is now a 1.2 report.
- `flowie-check <built-folder> [/page ...]` checks a built site from its
  folder (`dist/`, `build/`), so a site whose pages are built by a script can
  be checked in a build with no server to start. FLOWIE serves the folder
  itself for the length of the run: on this machine's own address only, reads
  only, nothing outside the folder (not through `../` and not through a
  link), no folder listings. The browser that reads the pages is kept off the
  internet, so a page can send nothing out and reads the same on every run.
- Errors and warnings, as ESLint has them. A label that is close to its
  heading but not the same ("Pricing" and "Simple pricing", "About" and
  "About us") is now reported as a warning that names the extra words; a
  label that is different ("Billing" and "Payments") is still an error.
  Warnings are listed, tracked in "since last run" until fixed, and shown in
  the verdict ("Passed with 1 warning"), but do not fail the build unless
  `--strict` is given. Before, a close label was not reported at all.
- A menu entry now also matches the short label a section shows above its
  heading ("the spark" above "The idea never happened."), as a reader sees
  it on arriving. Found by running the code checks on real case-study pages,
  where it was the cause of every false alarm. A word with an apostrophe
  ("don't") is one word. A link with no real address no longer claims that
  clicking it does nothing, which is untrue when a script handles the click;
  it says the link has no address to open in a new tab, copy or share. The
  fix names both cases, as the `anchor-is-valid` lint rule does: a link that
  takes the reader somewhere gets that address; one that does something on
  the page becomes a button. The rule's heading is now "Link has no working
  address" (was "Link goes nowhere", untrue when a script moves the reader), and its pass line is "Every link
  has a working address".
- The weekly sweep is removed (its two scripts, the launchd schedule and the
  example targets file). It ran a full AI review of every project on a timer;
  the code checks in a project's own build do that job at no cost and with
  the same result every time. `operator/SECURITY.md` now covers the code
  checks and the AI review.

## [2.11] — 2026-12

- Adds one invariant, the first whose pair is one-sided. `rendered-value`:
  every value on screen is a real value, never the code's word for a
  missing one (`undefined`, `NaN`, `[object Object]`, `Invalid Date`,
  `null`, an unfilled template tag). The slot promises a value and shows the
  absence of one, so the page contradicts itself; provable from the screen
  alone. Words shown on purpose as code are not findings. Runs under the
  default lens. Regression case `010-rendered-value` defends it. Motivated
  by a raw translation key that reached the screen in a real app.
- Scored blind on all ten cases (2026-12-09, `claude-sonnet-5-5`): 10 caught,
  including 007, which was partial on v2.9 and v2.10, and 009, scored for the
  first time.

## [2.10] — 2026-11

- Current release. Makes the **fact-or-opinion mark a rule instead of a
  choice**, and adds one invariant.
- A finding's `kind` is now derived from its name. Only the named invariants
  are `deterministic`; `heuristic:<name>` findings and the new
  `candidate:<name>` findings are `judgment`. A candidate is a provable-looking
  contradiction that matches no named invariant: it is reported with its
  evidence, but a run may not call it deterministic, coin an invariant name for
  it, or stretch a named invariant to cover it. Candidates that keep recurring
  are how the library grows, each with a regression case.
- `value-parity` — the same quantity shown in more than one place must agree
  in value, sign and unit, and a number shown beside the figures it is computed
  from must equal the arithmetic. Provable from the screen alone; if proving
  it needs outside knowledge or an assumption about which figures relate, it is
  a candidate instead. Runs under the **friction** lens. Regression case
  `007-extract-from-screenshot` defends it.
- Report contract 1.1: the name-to-kind rule, the candidate form, and the
  sentence claiming deterministic findings show "zero variance" replaced with
  what is true — a deterministic finding is checkable, but while a model
  executes the checks a run can miss one.
- `scripts/check_report.py` reads the invariant names from the script and, for
  contract 1.1 reports, treats a name-and-kind mismatch as a problem instead of
  a warning.
- Motivated by blind runs of v2.9 that marked heuristics deterministic, marked
  a named invariant judgment, and coined invariant names on the spot — more
  than half the findings marked deterministic in two runs of one project
  carried names outside the library.

## [2.9] — 2026-08

- Added two **order-parity invariants**, closing a gap the
  v2.8 set could not see: an ordering defect where neither side is a nav
  control.
- `enumeration-order` — text that names items in an order commits to that
  order. A heading, legend, caption, or summary sentence naming two or more
  things must render them in the order it names them. This is the prose
  sibling of `indexed-order`, which was scoped to nav-style controls (nav,
  TOC, breadcrumb, tab strip, stepper), so a heading reading "Inflow vs.
  Outflow" directly above an Outflow-first legend passed every check. Purely
  mechanical: read the label's order out as a list, compare to DOM order.
- `operand-order` — when a derived value is shown beside the operands it is
  computed from, the operands must read in the operation's order
  (`net = in − out` ⇒ In precedes Out). Reading order that contradicts
  operation order makes the reader invert the sign or backtrack to repair it.
  Proven arithmetically rather than argued: compute the derivation in rendered
  order and compare it to the printed result. Skipped when the formula is
  neither stated nor inferable.
- Wired into the lenses: `enumeration-order` runs under **navigator**
  (ordering/wayfinding) and **a11y** (announced order vs. visual order);
  `operand-order` runs under **friction** (the sign-flip backtrack is a
  comprehension cost).
- Motivated by a field miss: a loan-ops console shipped queue cards rendering
  outflow before inflow while its own section heading, its Net Flow sub-label
  (`+203 in · -91 out`), and its explanatory copy all named inflow first — and
  the legend under that heading disagreed with the heading. Regression case
  `008-enumeration-order` defends both invariants.

## [2.8] — 2026-07

- Licensing cleanup only — the script's attribution block now
  matches the repo's CC BY 4.0 license (use, adapt, and share with credit),
  replacing the former "do not republish without permission" line, which
  contradicted the LICENSE. No behavioral changes from 2.7.

## [2.7] — 2026-07

- Added the `single-affordance` invariant: a state transition
  should have one canonical control.
- Repositioned FLOWIE as input/output tool-agnostic: inputs are modalities
  (screenshot, code, live URL, prose, or a live MCP connection from any
  source — a design-tool MCP server, a browser/DOM MCP); export is a single
  neutral build spec (structure / routes / components / state / interactions)
  replacing the per-tool V0/Figma/Framer templates. Deploy targets
  (localhost, Netlify) are examples, not integrations.
- New `<affordance>` step builds the inverse map (transition → controls) and
  flags any transition driven by more than one control (e.g., a segmented toggle
  duplicated by inline links), recommending which control is canonical.
- Motivated by a missed duplicate Legible/Raw toggle on an attestation card in
  the NEAR AI / IronClaw concept prototype; captured as regression case
  `cases/002-duplicate-affordance`.
- Role-based critique lenses: an optional navigator / friction / a11y selector
  that scopes the existing passes (coupling, affordance, interaction,
  heuristics) to one perspective — same analysis engine, focused output. No
  lens selected ⇒ the full critique, unchanged.
- Parity rule: a version's `.xml` and `.txt` must be identical except for the
  `.txt` usage preamble (v2.6's `.xml` silently lost its heuristics block this
  way). `scripts/check_parity.sh` enforces it — run before cutting a release.

## [2.6] — 2026-06

- Structure extraction: FLOWIE now builds its own model from
  whatever artifact it's given (screenshot, code, Figma, or prose) instead of
  asking the user to inventory the UI.
- Cross-component coupling checks against a named invariant library (indexed
  order, label parity, count parity, control-has-effect, reversible nav).
- Interaction-consequence tracing — evaluates the state after an action, not
  just the resting layout.
- Graceful coverage handling: asks for more input only when a check is blocked,
  otherwise marks findings unverified and proceeds.
- Invariants/contract output as a change-impact checklist.
- Motivated by a missed nav↔content order mismatch; captured as regression
  case `cases/001-nav-content-order`.

## [2.5] — 2025-07

- Built-in schema templates (Figma JSON, Framer, V0-compatible skeleton).
- Guided or Quick Start input options; support for conditional, role-based, and bulk flow variants.
- Built-in usability heuristic and display-design evaluation.
- Lightweight agent model (navigator, friction tester, accessibility checker).

## [2.2]

- Used in real projects (e.g. BRIDGEGOOD apprentice database); refined onboarding clarity and schema logic.

## [1.x]

- Initial public versions and early practitioner testing.
