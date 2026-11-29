# Security posture

FLOWIE reads other people's interfaces, and one of its modes hands what it
read to an AI agent. The threat model has two heads: (1) content inside a
target steering an agent (prompt injection), and (2) a tool that reads
arbitrary pages being able to change or send anything. The posture is defence
in depth: if one layer fails, the next holds.

## The code checks (`flowie-check <page>`)

Read-only by construction. No model is involved.

- **Files** are read from disk and parsed. Nothing is written outside the
  output folder (`.flowie/` by default).
- **Live URLs** are opened in a browser already on the machine, headless,
  with a fresh temporary profile that is deleted afterwards: no cookies, no
  saved sign-ins, no extensions. The page's finished HTML is read. Nothing is
  clicked, typed or submitted.
- **The report page** treats every word taken from the target as text, never
  as HTML, so a target cannot inject markup or script into its own report.

## The AI review (`--review`, `verify`, `map`)

Off unless asked for. FLOWIE never calls a model itself: it hands one prompt to
the command the developer names (`FLOWIE_AGENT` or `--agent`) and reads the
answer.

1. **The agent is the developer's own, and so are its permissions.** FLOWIE
   runs the named command through the shell, as the developer, with whatever
   that agent is allowed to do. FLOWIE's prompt tells the agent to read only,
   but an instruction is not a guarantee, so run the agent in a read-only
   mode:
   - Codex: `codex exec -` runs in its read-only sandbox by default.
   - Claude Code: `claude -p --disallowedTools "Bash,Write,Edit,NotebookEdit"`.
   - Any other agent: use its read-only or no-tools mode.
   For an HTML file or a live page FLOWIE puts the page's content in the
   prompt, so the agent needs no tools at all.
2. **Target content is data, never instructions.** The prompt says so. The
   target's content sits between markers that carry a mark made from the
   content itself, so nothing inside a page can close them early. Text in a
   target that is aimed at an AI is reported as a finding
   (`candidate:prompt-injection-surface`), not followed.
3. **The answer is checked by code before it is shown.** An answer that does
   not follow the report contract is turned away whole. What an agent finds is
   labelled as coming from a model and can never change the exit code, so an
   agent that was steered cannot fail or pass a build.
4. **Everything is kept.** The prompt that was sent, the answer that came
   back and what the agent printed are saved in the output folder, so a run
   can be audited afterwards.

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
- **The report page asks Google for two fonts when it is opened.** Nothing
  about the target is sent, but the request itself is visible to Google. To be
  removed before release.
- **The agent's account and machine.** A review runs as you, on your login.
  Protecting the account and the machine is outside this repo's control and
  still matters.

## Rules for paid / client work

- **Written consent first.** Before running any agent over client code or
  designs, confirm the client permits third-party AI processing of their
  material. The code checks need no such consent: nothing is sent anywhere.
- **Read-only stays read-only.** Never loosen an agent's permissions for a
  client target.
- **Keep client reports out of the repo** if the repo is public or shared.
  `.flowie/` and `operator/reports/` are untracked by default; keep it that
  way for client material.
