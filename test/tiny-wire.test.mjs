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

test('the report carries the fonts Tiny Wire names, and loads nothing from the internet', async () => {
  const { FONTS, renderReport } = await import('../dist/report/render.js')
  // The families Tiny Wire's fonts.css loads from Google are the ones the report must carry.
  const fontsCss = readFileSync(`${FOLDER}/fonts.css`, 'utf8')
  const named = [...fontsCss.matchAll(/family=([^:&"]+)/g)].map(([, name]) =>
    name.replaceAll('+', ' '),
  )
  const carried = FONTS.map((font) => font.family)
  for (const family of named)
    assert.ok(
      carried.includes(family),
      `Tiny Wire's fonts changed: the report does not carry "${family}". Add it to assets/fonts/ and FONTS in src/report/render.ts.`,
    )

  const report = JSON.parse(readFileSync('examples/settings-report.json', 'utf8'))
  const html = renderReport(report)
  assert.doesNotMatch(html, /@import|<link[^>]+stylesheet|src=["']https?:|url\(["']?https?:/)
  assert.equal(html.match(/@font-face/g)?.length, FONTS.length)
})
