// Hands a prompt to the AI agent the person chose and returns what it printed. The agent is any command: FLOWIE knows nothing about which one it is.
import { spawnSync } from 'node:child_process'

/** How long an agent may take before the run gives up on it. */
const TIME_LIMIT_MS = 20 * 60 * 1000

export type Answer = { ok: true; text: string } | { ok: false; why: string }

/**
 * Runs the command with the prompt on its standard input and reads the answer from its standard
 * output. A command that takes a file instead can say where with {prompt}, which becomes the path
 * of the saved prompt. What the agent prints as it works (its error output) goes straight to the
 * terminal, so the person sees it working.
 */
export function askAgent(command: string, prompt: string, promptPath: string): Answer {
  const takesFile = command.includes('{prompt}')
  const line = takesFile ? command.replaceAll('{prompt}', JSON.stringify(promptPath)) : command
  const run = spawnSync(line, {
    shell: true,
    input: takesFile ? '' : prompt,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
    timeout: TIME_LIMIT_MS,
  })
  if (run.error) {
    const timedOut = (run.error as NodeJS.ErrnoException).code === 'ETIMEDOUT'
    return {
      ok: false,
      why: timedOut
        ? 'Your agent took more than 20 minutes, so FLOWIE stopped waiting.'
        : `Your agent command could not be started: ${run.error.message}`,
    }
  }
  if (run.status !== 0)
    return { ok: false, why: `Your agent command stopped with an error (exit ${run.status}).` }
  if (!run.stdout.trim()) return { ok: false, why: 'Your agent command printed nothing.' }
  return { ok: true, text: run.stdout }
}
