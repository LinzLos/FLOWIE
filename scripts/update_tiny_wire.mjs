// Copies a Tiny Wire release into vendor/tiny-wire/ and records its fingerprints, so the copy can be proven unedited: npm run tiny-wire -- 1.8
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const version = process.argv[2] ?? ''
if (!/^\d+\.\d+(\.\d+)?$/.test(version)) {
  console.error('Name the Tiny Wire version to copy, for example: npm run tiny-wire -- 1.8')
  process.exit(2)
}

const FOLDER = 'vendor/tiny-wire'
const FILES = ['tokens.css', 'base.css', 'components.css', 'fonts.css']
const fontsBefore = readFileSync(`${FOLDER}/fonts.css`)

// Everything is downloaded before anything is written, so a failed download changes nothing.
const release = []
for (const file of FILES) {
  const url = `https://raw.githubusercontent.com/LinzLos/tiny-wire/v${version}/lib/${file}`
  const response = await fetch(url)
  if (!response.ok) {
    console.error(
      `Could not get ${file} from Tiny Wire v${version} (${response.status}). Is there a v${version} tag?`,
    )
    process.exit(1)
  }
  release.push({ file, bytes: Buffer.from(await response.arrayBuffer()) })
}

for (const { file, bytes } of release) writeFileSync(`${FOLDER}/${file}`, bytes)
const sums = release.map(
  ({ file, bytes }) => `${createHash('sha256').update(bytes).digest('hex')}  ${file}`,
)
writeFileSync(`${FOLDER}/SHA256SUMS`, `${sums.join('\n')}\n`)
writeFileSync(`${FOLDER}/.tinywire-version`, `${version}\n`)

console.log(
  `Copied Tiny Wire ${version} into ${FOLDER}/ and recorded its fingerprints in SHA256SUMS.`,
)
const fontsAfter = release.find(({ file }) => file === 'fonts.css').bytes
if (!fontsAfter.equals(fontsBefore))
  console.log(
    "Tiny Wire's fonts.css changed: update the fonts the report carries (assets/fonts/), or npm run check will say they no longer match.",
  )
console.log('Next: npm run check, then look at a report.')
