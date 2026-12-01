// Tests that what FLOWIE reads (a page, a saved run, an agent's answer) can never make it write elsewhere, act on the terminal, or speak to the agent as instructions.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const PAGE = 'test/pages/clean.html'
const run = (...args) => spawnSync('node', ['dist/cli.js', ...args], { encoding: 'utf8' })
// Making a link on Windows needs extra rights, so the link tests run on Mac and Linux.
const links = process.platform === 'win32' ? 'links need extra rights on Windows' : false

test(
  'a link planted where the report goes is replaced, and the file it pointed at is untouched',
  { skip: links },
  () => {
    const place = mkdtempSync(join(tmpdir(), 'flowie-link-'))
    const out = join(place, 'out')
    mkdirSync(out)
    const victim = join(place, 'victim.txt')
    writeFileSync(victim, 'mine')
    for (const name of ['report.json', 'report.html']) symlinkSync(victim, join(out, name))
    const result = run(PAGE, '--out', out)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(readFileSync(victim, 'utf8'), 'mine')
    assert.match(readFileSync(join(out, 'report.json'), 'utf8'), /"tool": "FLOWIE"/)
    assert.deepEqual(
      readdirSync(out).filter((name) => name.endsWith('.tmp')),
      [],
    )
  },
)

test(
  'an output folder that is a link to another place is refused, and nothing is written there',
  { skip: links },
  () => {
    const place = mkdtempSync(join(tmpdir(), 'flowie-link-'))
    const elsewhere = join(place, 'elsewhere')
    mkdirSync(elsewhere)
    const out = join(place, 'out')
    symlinkSync(elsewhere, out)
    const result = run(PAGE, '--out', out)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /is a link to another place/)
    assert.deepEqual(readdirSync(elsewhere), [])
  },
)

test('a runs folder that is a link to another place is refused too', { skip: links }, () => {
  const place = mkdtempSync(join(tmpdir(), 'flowie-link-'))
  const elsewhere = join(place, 'elsewhere')
  mkdirSync(elsewhere)
  const out = join(place, 'out')
  mkdirSync(out)
  symlinkSync(elsewhere, join(out, 'runs'))
  const result = run(PAGE, '--out', out)
  assert.equal(result.status, 2)
  assert.deepEqual(readdirSync(elsewhere), [])
})
