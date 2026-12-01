// Writes RULES.md from the built tool and the current critique script. Run `npm run rules-page` after changing a rule.
import { readFileSync, writeFileSync } from 'node:fs'
import { rulesPage } from '../dist/report/rules-page.js'

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'))
writeFileSync('RULES.md', rulesPage(readFileSync(manifest.script.xml, 'utf8')))
console.log('Wrote RULES.md')
