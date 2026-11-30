// Tests the rules page (RULES.md): it is exactly what the rule list and the critique script make, and every rule is on it with its example.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { rulesPage } from '../dist/report/rules-page.js'
import { RULES } from '../dist/report/rules.js'

const script = () =>
  readFileSync(JSON.parse(readFileSync('manifest.json', 'utf8')).script.xml, 'utf8')

test('RULES.md is up to date', () => {
  assert.equal(
    readFileSync('RULES.md', 'utf8'),
    rulesPage(script()),
    'RULES.md is out of date: run npm run rules-page',
  )
})

test('every rule has its own entry, its example and what it applies to', () => {
  const page = rulesPage(script())
  for (const rule of RULES) {
    assert.match(page, new RegExp(`^## \`${rule.name}\`$`, 'm'), rule.name)
    assert.ok(page.includes(rule.example), `${rule.name}: example`)
  }
  assert.equal(page.match(/^Applies to: /gm).length, RULES.length)
})
