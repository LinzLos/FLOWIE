<!-- How flowie-check works, for a developer deciding whether to trust its verdict: one run, step by step, and what it does and doesn't do. -->

# How FLOWIE works

FLOWIE checks that the parts of a page agree: a menu names the sections that are there, a tab opens what it says, a link goes somewhere. Code does the checking, and gives the same answer every time. Your own AI can add a review, but it never decides whether the run passes.

## One run, step by step

You build your site and type `npx flowie-check`.

1. **It finds your site.** It looks in `dist/`, `build/` and `out/`. If it finds more than one, it names them and stops, since one may be left over from an older build.
2. **It reads each page** you named, or the home page if you named none.
3. **It finds the menus and tabs** whose links point to places on the same page.
4. **It runs seven rules** on the page. Each rule says passed, failed, or nothing to check.
5. **It writes the report**: every problem, where it is, and a suggested fix. It also says what changed since the last run.
6. **It sets the exit code**, so a build can stop on it.

## How it reads a page

| You give it | What happens |
|---|---|
| An HTML file | It's read as written. Scripts don't run, so a page a script builds looks empty, and FLOWIE says so. |
| A live address | It opens in your own Chrome, Edge, Brave or Chromium, with an empty profile, and FLOWIE waits up to 5 seconds for the page's scripts. |
| A built folder | FLOWIE serves the folder on your machine only, then opens each page with the internet cut off. The server only reads, and never hands out anything outside the folder. |

Nothing is clicked. Text a reader doesn't see as words is left out: scripts, styles, parts marked `hidden`, an icon's tooltip, and icon-font words marked `aria-hidden`.

The report shows a picture of each page read in the browser: its first screen, 1280 × 800, so you can see what was checked. The checks read the whole page; the picture is only the top of it. An HTML file has no picture, since no browser opened it.

## What a rule does

A rule compares two things the page says. A tab labelled "Billing" opens a section headed "Payments": that's an error. A menu link "Pricing" opens "Simple pricing": that's a warning, close but not the same words.

Code checks seven of FLOWIE's ten rules. When a rule finds nothing to compare, it says "nothing to check". It never passes something it couldn't see.

Each rule, with an example and what it can't catch: [RULES.md](RULES.md).

## The AI review

FLOWIE has no AI of its own. With `--review`, it writes one question for the AI you already use:

- what code already found, so the AI doesn't repeat it;
- the page as FLOWIE read it;
- FLOWIE's review script, grounded in human-factors research;
- the shape the answer must take.

FLOWIE tells you the question's size before sending it, so you see the cost first. The answer is checked against the [report contract](REPORT-CONTRACT.md) before it's shown; an answer that breaks it is turned away, with the reasons. What the AI found sits in its own section and never fails the run, because an AI can find different things each time.

The page is handed to the AI as data, never as instructions. Use your AI's read-only mode; the [README](README.md#add-your-ai-agents-review) lists the commands.

## Exit codes

| Code | Means |
|---|---|
| 0 | Passed. Warnings and AI findings may still be listed. |
| 1 | Code found an error, or a warning with `--strict`. |
| 2 | Nothing was checked: the page had nothing to compare, or the command was wrong. |

Exit 2 stops a build too, so a page the rules couldn't see never counts as a pass. If that's expected, add `--allow-empty`.

## What stays on your machine

Everything FLOWIE writes goes in `.flowie/`: the report page, the same report as JSON for tools and agents, and the last 50 runs of each page, so it can say what was fixed and what's new. FLOWIE sends nothing about you or your project anywhere. The only thing it sends is the question to your AI, when you ask for a review. (A live page you name loads whatever it loads, as in any browser.)

## What it can't see

- Pages behind a sign-in. FLOWIE knows a sign-in page by its form (a password, a one-time code, or an email box with sign-in words) and says when it read one, so a pass there isn't mistaken for a pass on the app. A sign-in that's only a button, like "Continue with Google", isn't recognised.
- Where CSS moves things on screen: order is read from the page's code.
- Three rules that need judgment: the same number agreeing everywhere, a way back from every screen, and one control for one change. Only the AI review checks those.

Something flagged that's fine, or a problem it missed? [Open an issue](https://github.com/LinzLos/FLOWIE/issues/new/choose).
