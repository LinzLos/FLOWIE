// Tests the command's own words, outside any check: --version, and how a mistake is shown.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const run = (...args) => spawnSync('node', ['dist/cli.js', ...args], { encoding: 'utf8' })

test('--version prints the version alone, the one in package.json', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const result = run('--version')
  assert.equal(result.status, 0)
  assert.equal(result.stdout, `${version}\n`)
})

test('a mistake is set apart and indented like every other message, and checks nothing', () => {
  const result = run('--nope')
  assert.equal(result.status, 2)
  assert.equal(result.stderr, '\n  Unknown option --nope. Run flowie-check --help.\n\n')

  const out = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  const verify = run('verify', 'test/pages/clean.html', '--out', out)
  assert.equal(verify.status, 2)
  assert.match(
    verify.stderr,
    /^\n {2}No earlier AI review of test\/pages\/clean\.html is saved here/,
  )
})
