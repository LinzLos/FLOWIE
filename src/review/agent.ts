// Hands a prompt to the AI agent the person chose and returns what it printed. The agent is any command: FLOWIE knows nothing about which one it is.
import { spawnSync } from 'node:child_process'
import { withoutControls } from '../untrusted.js'

/** How long an agent may take before the run gives up on it. */
const TIME_LIMIT_MS = 20 * 60 * 1000

/** How many of the agent's own last lines are shown when it fails. */
const LAST_LINES = 8

export type Answer =
  | { ok: true; text: string; log: string; seconds: number }
  | { ok: false; why: string; log: string; text: string }

/** The last few lines the agent printed as it worked, to show why it failed. */
export function lastLines(log: string): string[] {
  return log
    .split('\n')
    .map((line) => withoutControls(line).trimEnd())
    .filter(Boolean)
    .slice(-LAST_LINES)
}

/** A path as one word for the shell, whatever is in it: a space, a `$`, a quote. */
const quoted = (path: string) =>
  process.platform === 'win32' ? `"${path}"` : `'${path.replaceAll("'", "'\\''")}'`

/**
 * Runs the command with the prompt on its standard input and reads the answer from its standard
 * output. A command that takes a file instead can say where with {prompt}, which becomes the path
 * of the saved prompt. What the agent prints as it works (its error output) is kept, not shown:
 * some agents print the whole prompt back there. The caller saves it and shows its last lines
 * only when the agent fails.
 */
export function askAgent(command: string, prompt: string, promptPath: string): Answer {
  const takesFile = command.includes('{prompt}')
  const line = takesFile ? command.replaceAll('{prompt}', quoted(promptPath)) : command
  const started = Date.now()
  const run = spawnSync(line, {
    shell: true,
    input: takesFile ? '' : prompt,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
    timeout: TIME_LIMIT_MS,
  })
  const log = run.stderr ?? ''
  const text = run.stdout ?? ''
  if (run.error) {
    const timedOut = (run.error as NodeJS.ErrnoException).code === 'ETIMEDOUT'
    return {
      ok: false,
      log,
      text,
      why: timedOut
        ? 'Your agent took more than 20 minutes, so FLOWIE stopped waiting. It may still be running: stop it if it is.'
        : `Your agent command could not be started: ${run.error.message}`,
    }
  }
  if (run.status === null)
    return {
      ok: false,
      log,
      text,
      why: `Your agent command was stopped (${run.signal ?? 'no reason given'}).`,
    }
  if (run.status !== 0)
    return {
      ok: false,
      log,
      text,
      why: `Your agent command stopped with an error (exit ${run.status}).`,
    }
  if (!text.trim()) return { ok: false, log, text, why: 'Your agent command printed nothing.' }
  return { ok: true, text, log, seconds: Math.round((Date.now() - started) / 1000) }
}
