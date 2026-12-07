// Keeps the README's "On every push" snippet and the CI job that proves it from drifting apart: the job differs on purpose (it tests the package as built, not the one on npm), so the steps that must match are compared here.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const readme = readFileSync('README.md', 'utf8')
const snippet = /## On every push[\s\S]*?```yaml\n([\s\S]*?)```/.exec(readme)?.[1] ?? ''
const workflow = readFileSync('.github/workflows/check.yml', 'utf8')
const job = workflow.slice(workflow.indexOf('readme-snippet:'))

/** The major version of each action a text uses: "actions/cache@v6", or a pinned one's "# v6.1.0". */
function majors(text) {
  const found = {}
  for (const [, name, tag, comment] of text.matchAll(
    /uses: (actions\/[\w-]+)@(\S+)(?: # (v[\d.]+))?/g,
  ))
    found[name] = (comment ?? tag).replace(/^v?(\d+).*$/, 'v$1')
  return found
}

test("the README's snippet and the CI job that proves it use the same steps", () => {
  assert.ok(snippet, 'the README has its "On every push" snippet')
  assert.deepEqual(majors(job), majors(snippet), 'the same actions, at the same major versions')
  for (const line of [
    'node-version: 24',
    'run: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0',
    'key: flowie-${{ github.ref_name }}-${{ github.run_id }}',
    'restore-keys: flowie-${{ github.ref_name }}-',
    'run: npx flowie-check',
  ])
    assert.ok(snippet.includes(line) && job.includes(line), line)
})
