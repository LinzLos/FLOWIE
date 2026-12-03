// Hands a prompt to the AI agent the person chose and returns what it printed. The agent is any command: FLOWIE knows nothing about which one it is.
import { spawn } from 'node:child_process'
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

/** How much an agent may print before FLOWIE stops it: far more than any answer needs. */
const MAX_BYTES = 64 * 1024 * 1024

/**
 * Runs the command with the prompt on its standard input and reads the answer from its standard
 * output. A command that takes a file instead can say where with {prompt}, which becomes the path
 * of the saved prompt. What the agent prints as it works (its error output) is kept, not shown:
 * some agents print the whole prompt back there. The caller saves it and shows its last lines
 * only when the agent fails. It does not block, so the caller can show the time going by.
 */
export function askAgent(command: string, prompt: string, promptPath: string): Promise<Answer> {
  const takesFile = command.includes('{prompt}')
  const line = takesFile ? command.replaceAll('{prompt}', quoted(promptPath)) : command
  const started = Date.now()
  return new Promise((done) => {
    const out: Buffer[] = []
    const err: Buffer[] = []
    let bytes = 0
    let stoppedFor: string | undefined
    const child = spawn(line, { shell: true, stdio: ['pipe', 'pipe', 'pipe'] })
    const stop = (why: string) => {
      stoppedFor ??= why
      child.kill('SIGTERM')
    }
    const timer = setTimeout(
      () =>
        stop(
          'Your agent took more than 20 minutes, so FLOWIE stopped waiting. It may still be running: stop it if it is.',
        ),
      TIME_LIMIT_MS,
    )
    const keep = (into: Buffer[]) => (chunk: Buffer) => {
      bytes += chunk.length
      if (bytes > MAX_BYTES) stop('Your agent printed more than 64 MB, so FLOWIE stopped it.')
      else into.push(chunk)
    }
    child.stdout.on('data', keep(out))
    child.stderr.on('data', keep(err))
    // An agent that stops reading its input early is not an error here; how it ends says what happened.
    child.stdin.on('error', () => {})
    child.stdin.end(takesFile ? '' : prompt)

    let running = false
    child.on('spawn', () => (running = true))
    child.on('error', (error) => {
      if (running) return
      clearTimeout(timer)
      done({
        ok: false,
        log: '',
        text: '',
        why: `Your agent command could not be started: ${error.message}`,
      })
    })
    child.on('close', (status, signal) => {
      clearTimeout(timer)
      const log = Buffer.concat(err).toString('utf8')
      const text = Buffer.concat(out).toString('utf8')
      if (stoppedFor) return done({ ok: false, log, text, why: stoppedFor })
      if (status === null)
        return done({
          ok: false,
          log,
          text,
          why: `Your agent command was stopped (${signal ?? 'no reason given'}).`,
        })
      if (status !== 0)
        return done({
          ok: false,
          log,
          text,
          why: `Your agent command stopped with an error (exit ${status}).`,
        })
      if (!text.trim())
        return done({ ok: false, log, text, why: 'Your agent command printed nothing.' })
      done({ ok: true, text, log, seconds: Math.round((Date.now() - started) / 1000) })
    })
  })
}
