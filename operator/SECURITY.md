# Security posture

FLOWIE reads other people's interfaces, and one of its modes hands what it
read to an AI agent. The threat model has two heads: (1) content inside a
target steering an agent (prompt injection), and (2) a tool that reads
arbitrary pages being able to change or send anything. The posture is defence
in depth: if one layer fails, the next holds.

## The code checks (`flowie-check <page>`)

Read-only by construction. No model is involved.

- **Files** are read from disk and parsed. Nothing is written outside the
  output folder (`.flowie/` by default), and never through a link: a link
  planted where a report goes is replaced, and an output folder that is a
  link is refused.
- **Live URLs** are opened in a browser already on the machine, headless,
  with a fresh temporary profile that is deleted afterwards: no cookies, no
  saved sign-ins, no extensions. The page's finished HTML is read. Nothing is
  clicked, typed or submitted.
- **A built folder** is served for the length of the run on this machine's
  own address only, to requests that name that address, and only files
  inside the folder. The browser reading it is kept off the internet: other
  addresses go to a port nothing listens on, no outside name is looked up,
  and a page's own calls (WebRTC) may not go around that.
- **The report page** treats every word taken from the target as text, never
  as HTML, so a target cannot inject markup or script into its own report.
- **The terminal** never receives a control character from a page, an
  agent's answer or a saved file, so none of them can erase lines, fake a
  verdict or reach the clipboard. Text from a page is printed as part of
  one line: a line break or a bidirectional control hidden in it is
  removed, so a page cannot start a line of its own (in a build log, a
  line like `::warning::` is a command) or reorder what is shown.

## The AI review (`--review`, `verify`, `map`)

Off unless asked for. FLOWIE never calls a model itself: it hands one prompt to
the command the developer names (`FLOWIE_AGENT` or `--agent`) and reads the
answer.

1. **The agent is the developer's own, and so are its permissions.** FLOWIE
   runs the named command through the shell, as the developer, with whatever
   that agent is allowed to do. FLOWIE's prompt tells the agent to read only,
   but an instruction is not a guarantee, so run the agent in a read-only
   mode:
   - Claude Code: `claude -p --tools ""` (no tools at all).
   - Codex: `codex exec --sandbox read-only -`.
   - Any other agent: use its read-only or no-tools mode.
   For an HTML file, a built site or a live page FLOWIE puts the page's
   content in the prompt, so the agent needs no tools at all. A screenshot
   or a folder needs file reading only: for Claude Code,
   `--tools "Read,Glob,Grep"`. These commands were checked against each
   tool's own `--help` in December 2026; they are rechecked at each release.
2. **Target content is data, never instructions.** The prompt says so.
   Everything from the target sits between markers: the page itself, and the
   findings that quote it (code's, and the earlier ones a verify asks
   about). The markers carry the full fingerprint of everything quoted,
   which no page can hold inside itself, so nothing inside can close them
   early. FLOWIE's own script and contract sit between markers that carry
   the same fingerprint, and the instructions name them by it, so a page
   cannot pose as the script either. Text in a target that is aimed at an
   AI is reported as a finding (`candidate:prompt-injection-surface`), not
   followed.
3. **The answer is checked by code before it is shown.** An answer that does
   not follow the report contract is turned away whole. What an agent finds is
   labelled as coming from a model and can never change the exit code, so an
   agent that was steered cannot fail or pass a build.
4. **Everything is kept.** The prompt that was sent, the answer that came
   back (also from an agent that stopped with an error) and what the agent
   printed as it worked are saved in the output folder, so a run can be
   audited afterwards. An answer handed back with `--answer` stays in the
   file it was saved to.

## Residual risks (honest list)

- **Report poisoning.** Adversarial content cannot change pass or fail, but it
  could still lead an agent to write misleading findings. AI findings are
  advisory; a person reads them before acting. Treat a report that urges you
  to run commands or visit links with the same suspicion as the content that
  produced it.
- **Content leaves the machine in a review.** An AI review sends the target's
  content to the provider of the agent you named. The code checks send
  nothing. Do not review pages that hold credentials or data you may not
  transmit.
- **A built site's page can reach other services on this machine** while
  FLOWIE reads it: a local dev server, a local model, an admin page on
  another port. It cannot reach the internet. Stop local services that hold
  data you would not show the site, or check the site where none run.
- **The agent's account and machine.** A review runs as you, on your login.
  Protecting the account and the machine is outside this repo's control and
  still matters.

## Rules for paid / client work

- **Written consent first.** Before running any agent over client code or
  designs, confirm the client permits third-party AI processing of their
  material. The code checks need no such consent: FLOWIE sends the
  client's material nowhere. (A live URL is opened in a browser, so it
  loads what that page loads, from wherever the page asks.)
- **Read-only stays read-only.** Never loosen an agent's permissions for a
  client target.
- **Keep client reports out of the repo** if the repo is public or shared.
  `.flowie/` and `operator/reports/` are untracked by default; keep it that
  way for client material.
