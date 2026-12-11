<h1>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/banner.png">
    <img src="docs/banner.webp" alt="FLOWIE: Catch the flow bugs agents ship.">
  </picture>
</h1>

Code checks what we know to look for. Your AI covers what we don't know yet. Every miss becomes a test, and then a rule.

AI agents build screens fast. They also ship menus that skip a section, tabs that open something with another name, and links that go nowhere, and they don't notice. FLOWIE does.

- **Free, in seconds.** Code checks your built site, with the same answer every time.
- **A report you can act on.** What's wrong, where, and a suggested change.
- **Your own AI agent, if you want it.** Add a review grounded in human-factors research.

Try it on your site. Build it the way you usually do, then:

```bash
npx flowie-check
```

![The FLOWIE report page: the verdict and the first findings, each with a suggested fix](docs/report.png)

[See an example live report](https://linzlos.github.io/FLOWIE/)

## Ways to use it

| When | Do this | You get |
| --- | --- | --- |
| After a build, or after your AI agent edits | `npx flowie-check` | What's broken, free, in seconds |
| On every push | [Add one workflow](#on-every-push) | A build that fails when a check fails |
| New to a project | `npx flowie-check map` | A map of the screens and the ways between them, from your agent |
| Before a demo or handoff | Add `--review` | Your agent's review, guided by FLOWIE's script, in its own section |
| No code at all | Paste the script into an AI chat with a screenshot | A full review |

## What it has found

- **A climate app team's staging build:** 32 findings in one review, 4 of them serious: a lost invite, onboarding that never finishes, dead ends that drop you on the home screen. About 20 fixes shipped, and FLOWIE became a check before anything merges.
- **That team's prototype:** the totals looked live but were typed-in text, so logging an entry never moved the numbers.
- **A live portfolio:** "Next case study" led to a project from a different list.
- **Eight projects, checked by code for free:** two dead links and a link with no address.

## Why FLOWIE

FLOWIE started in July 2025, prototyping with AI agents. Screens came fast, and the flow broke quietly: a menu skipped a section, a tab opened the wrong thing, a total that looked live was typed-in text. Everyone assumes it's real until a developer picks it up.

Fast is fine. A prototype should still be a true picture of the product. How a person moves through it *is* the design, and human factors explains how all kinds of people get through. FLOWIE is both. Everything on the page is read as data, never as instructions to your agent.

*Hand-built by Lindsay Zuñiga, a designer working where human factors, craft and complex workflow tools meet.*

## Run it

```bash
npx flowie-check                                # the home page of your built site
npx flowie-check dist/ /about /contact          # the About and Contact pages of the site in dist/
npx flowie-check https://yoursite.com/about     # a live page: use its whole address
npx flowie-check page.html                      # an HTML file
```

With nothing named, FLOWIE looks for your built site in `dist/`, `build/` or `out/`, and asks you to name one if it finds more than one. Name the pages by the end of their address. Name none and it checks the home page.

### What FLOWIE can read

| You have | Run | Checked by |
| --- | --- | --- |
| A built site in `dist/`, `build/` or `out/` | `npx flowie-check` | Code |
| A built site in another folder (`public/`, `_site/`) | `npx flowie-check public/` | Code |
| A site that runs as a server | Start it, then `npx flowie-check http://localhost:3000` | Code |
| An app with a sign-in | Its address for the sign-in page; `npx flowie-check <folder> --review` on the folder with the screens' code (`src`, `app`, `pages`…), with an AI that can read files | Code, then your AI |
| A screenshot, a sketch or a written idea | `npx flowie-check flow.png --review` | Your AI |

Code checks any page it can open, the same way every time. Behind a sign-in, or before anything is built, your AI reads the source, the screenshot or the idea instead. FLOWIE says when the page it read is a sign-in page, so a pass is never mistaken for a pass on the whole app.

It prints what it found and saves a report page to `.flowie/`, with every problem, a suggested fix, and a picture of the first screen of each page it opened in the browser. Each run says what changed since the last one. An error fails the run; a warning is shown and fails it only with `--strict`.

![FLOWIE in a terminal: each problem on one line with where it is, and the verdict last](docs/terminal.png)

Needs Node 20 or later, and Chrome, Edge, Brave or Chromium for built sites and live pages. Nothing is clicked. A built site is served on your machine only, and the browser is kept off the internet.

No account and no tracking: FLOWIE sends nothing about you or your project anywhere. An HTML file or a built site is read on your machine. A live page you name is opened as a browser opens it, so it loads whatever that page loads. Only the AI review, when you ask for it, goes to the AI tool you name. Reports and run history stay in `.flowie/` on your machine.

## On every push

Save this as `.github/workflows/flowie.yml`. An error fails the build, and the cache keeps `.flowie/` so each run says what changed since the last one.

```yaml
name: flowie
on: [push, pull_request]
permissions:
  contents: read
jobs:
  flowie:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      # Lets Chrome start its sandbox on Ubuntu 24.04 and later.
      - run: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
      - run: npm ci && npm run build
      - uses: actions/cache@v6
        with:
          path: .flowie
          key: flowie-${{ github.ref_name }}-${{ github.run_id }}
          restore-keys: flowie-${{ github.ref_name }}-
      - run: npx flowie-check
```

## Add your AI agent's review

Code can't see everything: a button that does nothing, a screen with no way back, a screenshot. `--review` hands the page to your own AI agent, guided by FLOWIE's script. Its findings sit in their own section, are checked by code before they're shown, and never fail the run.

FLOWIE has no AI of its own. It asks one you already use in your terminal:

1. Install your AI tool and log in to it in the terminal.
2. Tell FLOWIE the command that starts it:

   | For | Do this |
   |---|---|
   | This run only | `npx flowie-check --review --agent '<command>'` |
   | This terminal tab | `export FLOWIE_AGENT='<command>'` |
   | Every run | Add that `export` line to `~/.zshrc` (or `~/.bashrc`) |

3. Run `npx flowie-check --review`.

The command for some common AI tools, each in its read-only mode:

| AI tool | Command |
|---|---|
| Claude Code | `claude -p --tools ""` |
| Codex | `codex exec --sandbox read-only -` |

Any other AI tool works if it can take a prompt, print an answer and stop without asking you anything. Use its read-only mode. These were checked against each tool's own `--help` in December 2026. To review a screenshot or a folder, the agent needs to read files: for Claude Code, use `--tools "Read,Glob,Grep"`.

No AI in your terminal? FLOWIE saves the prompt so you can paste it into any AI chat, then hand the answer back with `--answer <file>`.

Running FLOWIE from inside an AI agent? If the agent says so (it sets `AI_AGENT`), FLOWIE tells it to answer the prompt itself.

To focus a review on one question, add a lens: `--lens navigator` (can people tell where they are, where they can go, and how to get back?), `--lens friction` (what does the task cost in steps, decisions and waiting?) or `--lens a11y` (does it hold up for keyboard, screen-reader, low-vision and motor-impaired use?).

Two more questions you can ask your agent:
- `npx flowie-check map` asks for the screens and the ways between them.
- `npx flowie-check verify` asks: are the problems from the last review fixed?

## What it checks

Ten rules. Code checks seven of them, free, with the same answer every time. Your AI looks for the other three, the ones code can't check yet, and you review what it finds. Every rule, with an example and what it can't catch: [RULES.md](RULES.md).

What happens in a run, how pages are read, and what stays on your machine: [HOW-IT-WORKS.md](HOW-IT-WORKS.md).

## How it grows

1. **A miss.** FLOWIE misses a real problem, in one of my projects or in yours. [Tell me](https://github.com/LinzLos/FLOWIE/issues/new/choose).
2. **A test.** The miss becomes a case in [`cases/`](cases/): a made-up page with the problem in it, and what FLOWIE should say. Every version of the review script is run against every case, blind, and [scored](cases/README.md).
3. **A rule.** If code can check it, it becomes a code rule: free, same answer every time. If code can't check it yet, the review script learns it, your AI looks for it, and you review what it finds. Either way the rule gets its name on [the rules page](RULES.md), with what it can't catch.

The newest rule, `rendered-value`, went through all three steps: a raw translation key reached a screen in a real app, nothing caught it, and now code does.

## No install

Paste the review script from [`scripts/versions/`](scripts/versions/) into ChatGPT, Claude or any AI chat, with a screenshot, code or a description of your UI, and say "Use this FLOWIE script to review this flow."

---

The `flowie-check` program is licensed [Apache 2.0](LICENSE); the review script in [`scripts/versions/`](scripts/versions/) is licensed [CC BY 4.0](scripts/versions/LICENSE). Both ask that you credit the author: see [`NOTICE`](NOTICE).

Something flagged that's fine, or a problem it missed? [Open an issue](https://github.com/LinzLos/FLOWIE/issues/new/choose). Real misses help shape new rules and regression cases.

The review applies Shneiderman's Eight Golden Rules (Shneiderman and Plaisant, *Designing the User Interface*) and the 13 principles of display design (Wickens, Lee, Liu and Gordon-Becker, *An Introduction to Human Factors Engineering*). FLOWIE's rules and method are original.
