// Tests that the copied Tiny Wire files are exactly the release they say they are: never edited by hand, nothing added or missing.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

const FOLDER = 'vendor/tiny-wire'
const UPDATE = 'To change version, run npm run tiny-wire -- <version>; never edit these files.'

test('the copied Tiny Wire files match the fingerprints of their release', () => {
  const version = readFileSync(`${FOLDER}/.tinywire-version`, 'utf8').trim()
  const sums = readFileSync(`${FOLDER}/SHA256SUMS`, 'utf8')
    .trim()
    .split('\n')
    .map((line) => line.split(/\s+/))
  const listed = sums.map(([, file]) => file).sort()
  const present = readdirSync(FOLDER)
    .filter((file) => file.endsWith('.css'))
    .sort()
  assert.deepEqual(
    present,
    listed,
    `The Tiny Wire files are not the ones its release has. ${UPDATE}`,
  )
  for (const [sum, file] of sums) {
    const actual = createHash('sha256')
      .update(readFileSync(`${FOLDER}/${file}`))
      .digest('hex')
    assert.equal(
      actual,
      sum,
      `${FOLDER}/${file} is not Tiny Wire ${version} as released. ${UPDATE}`,
    )
  }
})
